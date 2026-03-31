import "dotenv/config";
import { signToken } from "./src/lib/jwt.js";
import { COOKIE_NAME } from "./src/lib/cookie.js";

async function run() {
  const token = signToken({ userId: "test-user-id", name: "Test" });
  
  const res = await fetch("http://localhost:3001/api/query", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-gemini-key": "fake-key-for-test",
      "Cookie": `${COOKIE_NAME}=${token}`
    },
    body: JSON.stringify({
      question: "Count the number of users",
      history: [],
      dbConfig: {
        mode: "demo"
      }
    })
  });
  
  const data = await res.json();
  console.log("Query Response:", JSON.stringify(data, null, 2));
}

run();
