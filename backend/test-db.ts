import { Client } from "pg";

async function run() {
  const client = new Client({
    connectionString: process.env.DEMO_DATABASE_URL!,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    const res = await client.query("SELECT 1 AS n");
    console.log("Result:", res.rows);
  } catch (err) {
    console.error("PG error:", err);
  } finally {
    await client.end();
  }
}

run();

run();
