import "dotenv/config";
import { generateSql } from "./src/lib/gemini.js";

async function run() {
  try {
    console.log("Testing generateSql...");
    // Use an invalid key just to see if we get API_KEY_INVALID or if it crashes locally before network
    const sql = await generateSql("gemini", "AIzaSyFakeKeyButNeedToTestIfItReachesNetwork_12345", "system prompt", "user message");
    console.log("Generated SQL:", sql);
  } catch (err) {
    console.error("Test failed with error:", err);
  }
}
run();
