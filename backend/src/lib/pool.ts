import "dotenv/config";
import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { createHash } from "crypto";
import pg from "pg";
import ws from "ws";
import { type Schema } from "./schema-analyzer.js";

neonConfig.webSocketConstructor = ws;

type AnyPool = pg.Pool | InstanceType<typeof NeonPool>;

function requireConnectionString(value: string | undefined, label: string): string {
  const normalized = value?.trim();
  if (!normalized) {
    throw new Error(`${label} is not set. Add it to backend/.env before querying this database.`);
  }
  return normalized;
}

/** Create the right pool type: Neon WS driver for neon.tech, standard pg for everything else */
function createPool(url: string, opts: { max?: number; idleTimeoutMillis?: number; connectionTimeoutMillis?: number } = {}): AnyPool {
  const normalizedUrl = requireConnectionString(url, "Database connection string");
  if (normalizedUrl.includes("neon.tech")) {
    return new NeonPool({ connectionString: normalizedUrl, ...opts });
  }

  // Standard pg — strip sslmode/channel_binding from URL, handle via ssl option
  const parsed = new URL(normalizedUrl);
  const needsSsl = ["supabase.co", "railway.app", "render.com", "amazonaws.com"]
    .some((h) => parsed.hostname.includes(h)) || parsed.searchParams.get("sslmode") === "require";
  parsed.searchParams.delete("sslmode");
  parsed.searchParams.delete("channel_binding");

  return new pg.Pool({
    connectionString: parsed.toString(),
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    ...opts,
  });
}

class PoolManager {
  private demoPool: AnyPool | null = null;
  private userPools = new Map<string, { connectionKey: string; pool: AnyPool }>();
  private schemaCache = new Map<string, { schema: Schema; expiresAt: number }>();
  private readonly SCHEMA_TTL_MS = 10 * 60 * 1000; // 10 minutes

  private getConnectionKey(userId: string, connectionString: string): string {
    const digest = createHash("sha256").update(connectionString).digest("hex");
    return `${userId}:${digest}`;
  }

  getSchemaCacheKey(
    userId: string,
    mode: "demo" | "custom",
    connectionString?: string,
  ): string {
    if (mode === "demo") {
      return "demo";
    }

    if (!connectionString) {
      throw new Error("connectionString is required for custom mode");
    }

    return this.getConnectionKey(userId, connectionString);
  }

  getDemoPool(): AnyPool {
    if (!this.demoPool) {
      const url = requireConnectionString(process.env.DEMO_DATABASE_URL, "DEMO_DATABASE_URL");

      this.demoPool = createPool(url, {
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
      });
    }

    return this.demoPool;
  }

  async getUserPool(userId: string, connectionString: string): Promise<AnyPool> {
    const normalizedConnectionString = requireConnectionString(connectionString, "Custom database connection string");
    const connectionKey = this.getConnectionKey(userId, normalizedConnectionString);
    const existing = this.userPools.get(userId);

    if (existing?.connectionKey === connectionKey) {
      return existing.pool;
    }

    if (existing) {
      await existing.pool.end();
    }

    const pool = createPool(normalizedConnectionString, {
      max: 5,
      idleTimeoutMillis: 60_000,
      connectionTimeoutMillis: 10_000,
    });

    this.userPools.set(userId, { connectionKey, pool });
    return pool;
  }

  setCachedSchema(key: string, schema: Schema): void {
    this.schemaCache.set(key, {
      schema,
      expiresAt: Date.now() + this.SCHEMA_TTL_MS,
    });
  }

  getCachedSchema(key: string): Schema | null {
    const entry = this.schemaCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.schemaCache.delete(key);
      return null;
    }
    return entry.schema;
  }

  invalidateSchemaCache(key: string): void {
    this.schemaCache.delete(key);
  }

  async getActivePool(
    userId: string,
    mode: "demo" | "custom",
    connectionString?: string,
  ): Promise<AnyPool> {
    if (mode === "demo") {
      return this.getDemoPool();
    }

    if (!connectionString) {
      throw new Error("connectionString is required for custom mode");
    }

    return this.getUserPool(userId, connectionString);
  }

  async testConnection(connectionString: string): Promise<void> {
    const normalizedConnectionString = requireConnectionString(connectionString, "Custom database connection string");
    const pool = createPool(normalizedConnectionString, {
      max: 1,
      connectionTimeoutMillis: 10_000,
    });

    try {
      const client = await pool.connect();
      await client.query("SELECT 1");
      client.release();
    } catch (err) {
      throw new Error(
        `Could not connect: ${err instanceof Error ? err.message : "unknown error"}`,
      );
    } finally {
      await pool.end();
    }
  }

  async destroyUserPool(userId: string): Promise<void> {
    const entry = this.userPools.get(userId);
    if (entry) {
      await entry.pool.end();
      this.userPools.delete(userId);
    }
  }

  async destroyAll(): Promise<void> {
    const tasks: Promise<void>[] = [];

    if (this.demoPool) {
      tasks.push(this.demoPool.end());
      this.demoPool = null;
    }

    for (const [userId, entry] of this.userPools) {
      tasks.push(entry.pool.end());
      this.userPools.delete(userId);
    }

    await Promise.all(tasks);
  }
}

export const poolManager = new PoolManager();
