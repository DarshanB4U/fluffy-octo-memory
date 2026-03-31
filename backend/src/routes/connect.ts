import { Router } from "express";
import { connectSchema } from "../lib/schema.js";
import { SchemaAnalyzer } from "../lib/schema-analyzer.js";
import { poolManager } from "../lib/pool.js";

export const connectRouter = Router();

connectRouter.post("/", async (req, res) => {
  const parsed = connectSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      data: null,
      error: parsed.error.issues[0]?.message ?? "Invalid request body",
    });
  }

  const { mode } = parsed.data;
  const connectionString = mode === "custom" ? parsed.data.connectionString : undefined;

  try {
    if (mode === "custom") {
      await poolManager.testConnection(connectionString!);
    }

    const pool = await poolManager.getActivePool(req.userId, mode, connectionString);
    const analyzer = new SchemaAnalyzer(pool);
    const schema = await analyzer.analyze();
    const schemaStr = SchemaAnalyzer.toPromptString(schema);

    const cacheKey = poolManager.getSchemaCacheKey(req.userId, mode, connectionString);
    poolManager.setCachedSchema(cacheKey, schema);
    console.log(`User ${req.userId} connected to ${mode} database (${schema.tables.length} tables found)`);

    return res.status(200).json({
      success: true,
      data: { schema, schemaStr, mode, connectionString: mode === "custom" ? connectionString : undefined },
      error: null,
    });
  } catch (err) {
    console.error("Failed to connect:", err);
    const message = err instanceof Error ? err.message : "Connection failed";
    return res.status(400).json({
      success: false,
      data: null,
      error: message,
    });
  }
});
