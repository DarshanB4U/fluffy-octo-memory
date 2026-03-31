import "dotenv/config";
import { poolManager } from "./src/lib/pool.js";
import { SchemaAnalyzer } from "./src/lib/schema-analyzer.js";

async function run() {
  try {
    console.log("Getting demo pool...");
    const pool = poolManager.getDemoPool();
    console.log("Analyzing schema...");
    const analyzer = new SchemaAnalyzer(pool);
    const schema = await analyzer.analyze();
    console.log("Schema connected and analyzed successfully!");
    console.log(Object.keys(schema).length + " tables found.");
    process.exit(0);
  } catch (error) {
    console.error("Error connected to demo DB:", error);
    process.exit(1);
  }
}

run();
