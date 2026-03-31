const BLOCKED_KEYWORDS = [
  "DROP",
  "DELETE",
  "TRUNCATE",
  "ALTER",
  "INSERT",
  "UPDATE",
  "CREATE",
  "GRANT",
  "REVOKE",
  "EXECUTE",
  "CALL",
  "COPY",
  "VACUUM",
];

const MAX_ROWS = 500;

export interface SafetyResult {
  safe: boolean;
  sanitizedSql?: string;
  reason?: string;
}

export function validateAndSanitize(sql: string): SafetyResult {
  const trimmed = sql.trim();

  // Block stacked queries (semicolons not at the very end)
  const withoutTrailingSemi = trimmed.replace(/;\s*$/, "");
  if (withoutTrailingSemi.includes(";")) {
    return { safe: false, reason: "Stacked queries are not allowed" };
  }

  // Uppercase for keyword matching (don't mutate original yet)
  const upper = trimmed.toUpperCase();

  // Must start with SELECT or WITH (for CTEs)
  if (!upper.startsWith("SELECT") && !upper.startsWith("WITH")) {
    return {
      safe: false,
      reason: "Only SELECT queries (including CTEs) are allowed",
    };
  }

  // If it starts with WITH, make sure it ends with a SELECT (not a DML)
  if (upper.startsWith("WITH")) {
    // Find the final statement keyword — it must be SELECT
    // Strip CTE bodies (rough check: last top-level keyword)
    const lastKeyword = upper
      .replace(/\([\s\S]*?\)/g, "") // strip parenthesised blocks
      .match(
        /\b(SELECT|INSERT|UPDATE|DELETE|DROP|TRUNCATE|ALTER|CREATE|GRANT|REVOKE)\b/g,
      );

    if (lastKeyword && lastKeyword[lastKeyword.length - 1] !== "SELECT") {
      return {
        safe: false,
        reason: "CTE must terminate with a SELECT statement",
      };
    }
  }

  // Block destructive keywords anywhere in the query
  for (const kw of BLOCKED_KEYWORDS) {
    // Use word boundary check to avoid false positives (e.g. "CREATED_AT" ≠ "CREATE")
    const re = new RegExp(`\\b${kw}\\b`);
    if (re.test(upper)) {
      return {
        safe: false,
        reason: `Keyword "${kw}" is not permitted`,
      };
    }
  }

  // Inject or enforce LIMIT
  const sanitized = enforceLimitClause(trimmed);

  return { safe: true, sanitizedSql: sanitized };
}

function enforceLimitClause(sql: string): string {
  // Remove trailing semicolons before processing
  const clean = sql.replace(/;\s*$/, "").trim();
  const upper = clean.toUpperCase();

  // Check if LIMIT already exists
  const limitMatch = upper.match(/\bLIMIT\s+(\d+)\b/);

  if (!limitMatch) {
    // No LIMIT — append one
    return `${clean} LIMIT ${MAX_ROWS}`;
  }

  const existingLimit = parseInt(limitMatch[1] ?? "0", 10);
  if (existingLimit > MAX_ROWS) {
    // Cap the existing limit
    return clean.replace(/\bLIMIT\s+\d+\b/i, `LIMIT ${MAX_ROWS}`);
  }

  return clean;
}
