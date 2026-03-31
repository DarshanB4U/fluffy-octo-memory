import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import pg from "pg";
import ws from "ws";
import { PrismaClient } from "./generated/prisma/client";

neonConfig.webSocketConstructor = ws;

const DATABASE_URL_ERROR =
  "DATABASE_URL is not set. Add it to backend/.env before using auth or dashboard features.";

let prismaClient: PrismaClient | null = null;

function createPrismaClient(): PrismaClient {
  const rawUrl = process.env.DATABASE_URL?.trim();
  if (!rawUrl) {
    throw new Error(DATABASE_URL_ERROR);
  }

  const isNeon = rawUrl.includes("neon.tech");
  const pool = isNeon
    ? new NeonPool({ connectionString: rawUrl })
    : new pg.Pool({
        connectionString: rawUrl,
        ssl: rawUrl.includes("supabase.co") ? { rejectUnauthorized: false } : undefined,
      });

  const adapter = new PrismaPg(pool as never);
  return new PrismaClient({ adapter });
}

function getPrismaClient(): PrismaClient {
  prismaClient ??= createPrismaClient();
  return prismaClient;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    return Reflect.get(getPrismaClient(), prop, receiver);
  },
});

export function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export { DATABASE_URL_ERROR };
