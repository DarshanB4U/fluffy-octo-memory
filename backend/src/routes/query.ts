import { Router } from "express";
import { querySchema } from "../lib/schema.js";
import { poolManager } from "../lib/pool.js";
import { SchemaAnalyzer } from "../lib/schema-analyzer.js";
import { runQuery, QueryExecutionError, type ChatResponse } from "../lib/queryEngine.js";

function friendlyDbError(msg: string): string {
  const lower = msg.toLowerCase();
  if (lower.includes("does not exist") && lower.includes("column")) {
    return "The generated query referenced a column that doesn't exist in your database. Try rephrasing your question.";
  }
  if (lower.includes("does not exist") && lower.includes("relation")) {
    return "The generated query referenced a table that doesn't exist in your database. Try rephrasing your question.";
  }
  if (lower.includes("statement_timeout") || lower.includes("canceling statement due to statement timeout")) {
    return "The query took too long to execute (10s limit). Try a more specific question or filter by a smaller date range.";
  }
  if (lower.includes("permission denied")) {
    return "Your database user doesn't have permission to access the requested data.";
  }
  if (lower.includes("syntax error")) {
    return "The AI generated invalid SQL. Try rephrasing your question differently.";
  }
  if (lower.includes("could not generate a valid query")) {
    return msg;
  }
  return `Query failed: ${msg}`;
}

const queryRouter = Router();

queryRouter.post("/", async (req, res) => {
  const aiKey = req.headers["x-ai-key"] || req.headers["x-gemini-key"];
  const aiProvider = req.headers["x-ai-provider"] || "gemini";

  if (typeof aiKey !== "string" || !aiKey) {
    return res.status(400).json({
      success: false,
      data: null,
      error: "x-ai-key header is required",
    });
  }

  if (typeof aiProvider !== "string") {
    return res.status(400).json({
      success: false,
      data: null,
      error: "x-ai-provider header must be a string",
    });
  }

  const parsed = querySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      data: null,
      error: parsed.error.issues[0]?.message ?? "Invalid request body",
    });
  }

  const { question, history, dbConfig } = parsed.data;

  try {
    let connectionString: string | undefined;
    if (dbConfig.mode === "custom") {
      connectionString = dbConfig.connectionString;
    }

    const pool = await poolManager.getActivePool(req.userId, dbConfig.mode, connectionString);

    const cacheKey = poolManager.getSchemaCacheKey(
      req.userId,
      dbConfig.mode,
      connectionString,
    );
    let schema = poolManager.getCachedSchema(cacheKey);
    if (!schema) {
      const analyzer = new SchemaAnalyzer(pool);
      schema = await analyzer.analyze();
      poolManager.setCachedSchema(cacheKey, schema);
    }

    const result = await runQuery(pool, schema, aiProvider, aiKey, question, history);

    // Conversational response — no SQL was executed
    if ("type" in result && result.type === "chat") {
      return res.status(200).json({
        success: true,
        data: null,
        error: null,
        chatMessage: (result as ChatResponse).message,
      });
    }

    return res.status(200).json({
      success: true,
      data: result,
      error: null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Query failed";

    // Query execution errors (bad SQL against user's DB) are not server errors
    if (err instanceof QueryExecutionError) {
      return res.status(200).json({
        success: true,
        data: null,
        error: null,
        queryError: friendlyDbError(message),
        sql: err.sql,
      });
    }

    return res.status(500).json({
      success: false,
      data: null,
      error: message,
    });
  }
});

export default queryRouter;
