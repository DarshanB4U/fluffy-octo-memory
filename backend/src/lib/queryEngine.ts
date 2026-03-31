import { generateSql, fixSql, classifyQuestion } from "./gemini.js";
import { validateAndSanitize } from "./safety.js";
import { type Schema, SchemaAnalyzer } from "./schema-analyzer.js";

type AnyPool = { connect: () => Promise<any> };

export type ChartHint =
  | "line"
  | "bar"
  | "pie"
  | "grouped_bar"
  | "scatter"
  | "table"
  | "text";

export interface QueryResult {
  sql: string;
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionMs: number;
  chartHint: ChartHint;
}

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

const STATEMENT_TIMEOUT_MS = 10_000;
const MAX_HISTORY_TURNS = 6;

function buildSystemPrompt(schemaStr: string): string {
  return `You are a PostgreSQL expert. Convert natural language questions to valid PostgreSQL SELECT queries.

Rules:
- Return ONLY the SQL query — no explanation, no markdown fences, no commentary
- Use only SELECT statements (CTEs with WITH...SELECT are allowed)
- Never use INSERT, UPDATE, DELETE, DROP, TRUNCATE, ALTER, CREATE, GRANT, REVOKE, EXECUTE, CALL, COPY, or VACUUM
- Always qualify ambiguous column names with the table name or alias
- Use proper JOIN syntax — never implicit comma joins
- For date/time filtering, use NOW() and intervals (e.g. NOW() - INTERVAL '30 days')
- The query will run against a PostgreSQL database — use only valid PostgreSQL syntax

${schemaStr}`;
}

function buildUserMessage(
  question: string,
  history: ConversationTurn[],
): string {
  const recentHistory = history.slice(-MAX_HISTORY_TURNS);

  if (recentHistory.length === 0) {
    return question;
  }

  const historyText = recentHistory
    .map((t) => `${t.role === "user" ? "User" : "Assistant"}: ${t.content}`)
    .join("\n");

  return `Conversation so far:\n${historyText}\n\nNew question: ${question}`;
}

function inferChartHint(
  columns: string[],
  rows: Record<string, unknown>[],
): ChartHint {
  if (rows.length === 0) return "table";

  // Single-value results → render as conversational text
  if (rows.length === 1 && columns.length <= 2) {
    return "text";
  }

  if (columns.length < 2) return "table";

  const lowerCols = columns.map((c) => c.toLowerCase());

  // Detect date/time column
  const hasDate = lowerCols.some(
    (c) =>
      c.includes("date") ||
      c.includes("day") ||
      c.includes("month") ||
      c.includes("week") ||
      c.includes("year") ||
      c.includes("time") ||
      c.includes("period"),
  );

  // Detect numeric columns (check first row)
  const firstRow = rows[0] ?? {};
  const numericCols = columns.filter((c) => {
    const val = firstRow[c];
    return typeof val === "number" || (typeof val === "string" && !isNaN(Number(val)));
  });
  const nonNumericCols = columns.filter((c) => !numericCols.includes(c));

  if (hasDate && numericCols.length >= 1) {
    return "line";
  }

  if (nonNumericCols.length === 1 && numericCols.length >= 2) {
    return "grouped_bar";
  }

  if (nonNumericCols.length === 1 && numericCols.length === 1) {
    // Pie for small result sets, bar otherwise
    return rows.length <= 6 ? "pie" : "bar";
  }

  if (numericCols.length >= 2 && nonNumericCols.length === 0) {
    return "scatter";
  }

  return "table";
}

export interface ChatResponse {
  type: "chat";
  message: string;
}

/** Error thrown when the generated SQL cannot be executed against the user's DB */
export class QueryExecutionError extends Error {
  constructor(
    message: string,
    public readonly sql: string,
  ) {
    super(message);
    this.name = "QueryExecutionError";
  }
}

export async function runQuery(
  pool: AnyPool,
  schema: Schema,
  aiProvider: string,
  aiKey: string,
  question: string,
  history: ConversationTurn[],
): Promise<QueryResult | ChatResponse> {
  const schemaStr = SchemaAnalyzer.toPromptString(schema);

  // Classify whether this question needs a DB query or is conversational
  const classification = await classifyQuestion(aiProvider, aiKey, question, schemaStr);
  if (classification.type === "chat") {
    return { type: "chat", message: classification.answer ?? "I can help you query your database. Ask me a question about your data!" };
  }

  const systemPrompt = buildSystemPrompt(schemaStr);
  const userMessage = buildUserMessage(question, history);

  // Generate SQL via selected AI Provider
  const rawSql = await generateSql(aiProvider, aiKey, systemPrompt, userMessage);

  // Safety validation
  const safetyResult = validateAndSanitize(rawSql);
  if (!safetyResult.safe) {
    throw new Error(`Generated SQL is unsafe: ${safetyResult.reason}`);
  }

  const sanitizedSql = safetyResult.sanitizedSql!;

  // Execute with timeout
  const client = await pool.connect();
  let start = Date.now();
  let finalSql = sanitizedSql;

  try {
    await client.query(`SET statement_timeout = ${STATEMENT_TIMEOUT_MS}`);

    let result: any;
    try {
      start = Date.now();
      result = await client.query(sanitizedSql);
    } catch (execErr) {
      // One retry — ask AI to fix the SQL
      const errorMsg = execErr instanceof Error ? execErr.message : String(execErr);

      let fixedSql: string;
      try {
        fixedSql = await fixSql(aiProvider, aiKey, sanitizedSql, errorMsg, schemaStr);
      } catch {
        // If AI fix itself fails, throw the original DB error
        throw new QueryExecutionError(errorMsg, sanitizedSql);
      }

      const fixedSafety = validateAndSanitize(fixedSql);
      if (!fixedSafety.safe) {
        throw new QueryExecutionError(
          `Could not generate a valid query for your question. Original error: ${errorMsg}`,
          sanitizedSql,
        );
      }

      try {
        start = Date.now();
        finalSql = fixedSafety.sanitizedSql!;
        result = await client.query(finalSql);
      } catch (retryErr) {
        // Both attempts failed — surface original error
        throw new QueryExecutionError(errorMsg, finalSql);
      }
    }

    const executionMs = Date.now() - start;
    const columns = result.fields.map((f: { name: string }) => f.name);
    const rows = result.rows as Record<string, unknown>[];
    const chartHint = inferChartHint(columns, rows);

    return {
      sql: finalSql,
      columns,
      rows,
      rowCount: rows.length,
      executionMs,
      chartHint,
    };
  } finally {
    client.release();
  }
}
