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

  const withoutTrailingSemi = trimmed.replace(/;\s*$/, "");
  if (withoutTrailingSemi.includes(";")) {
    return { safe: false, reason: "Stacked queries are not allowed" };
  }

  const upper = trimmed.toUpperCase();

  if (!upper.startsWith("SELECT") && !upper.startsWith("WITH")) {
    return {
      safe: false,
      reason: "Only SELECT queries (including CTEs) are allowed",
    };
  }

  if (upper.startsWith("WITH")) {
    const lastKeyword = upper
      .replace(/\([\s\S]*?\)/g, "")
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

  for (const kw of BLOCKED_KEYWORDS) {
    const re = new RegExp(`\\b${kw}\\b`);
    if (re.test(upper)) {
      return {
        safe: false,
        reason: `Keyword "${kw}" is not permitted`,
      };
    }
  }

  const sanitized = enforceLimitClause(trimmed);

  return { safe: true, sanitizedSql: sanitized };
}

function enforceLimitClause(sql: string): string {
  const clean = sql.replace(/;\s*$/, "").trim();
  const upper = clean.toUpperCase();

  const limitMatch = upper.match(/\bLIMIT\s+(\d+)\b/);

  if (!limitMatch) {
    return `${clean} LIMIT ${MAX_ROWS}`;
  }

  const existingLimit = parseInt(limitMatch[1] ?? "0", 10);
  if (existingLimit > MAX_ROWS) {
    // Cap the existing limit
    return clean.replace(/\bLIMIT\s+\d+\b/i, `LIMIT ${MAX_ROWS}`);
  }

  return clean;
}
