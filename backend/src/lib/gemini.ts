import { GoogleGenAI } from "@google/genai";

const GEMINI_MODEL = "gemini-2.5-flash";
const OPENAI_MODEL = "gpt-4o";
const OPENROUTER_MODEL = "google/gemini-2.5-flash"; // Fast default for OpenRouter
const TEMPERATURE = 0.1;
const MAX_RETRIES = 2;
const BASE_DELAY_MS = 500;

interface OpenAICompatResponse {
  error?: {
    message?: string;
  };
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

function stripMarkdownFences(text: string): string {
  return text
    .replace(/^\s*```(?:sql)?\s*/i, "")
    .replace(/\s*```\s*$/, "")
    .trim();
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOpenAICompat(
  apiUrl: string,
  apiKey: string,
  modelName: string,
  systemPrompt: string,
  userMessage: string,
): Promise<string> {
  const res = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: modelName,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
      temperature: TEMPERATURE,
    }),
  });

  const data = (await res.json()) as OpenAICompatResponse;
  if (!res.ok) {
    throw new Error(
      `API Error: ${data.error?.message || JSON.stringify(data)}`,
    );
  }
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("API Error: empty completion response");
  }
  return content;
}

export async function generateSql(
  provider: string,
  apiKey: string,
  systemPrompt: string,
  userMessage: string,
): Promise<string> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      await sleep(BASE_DELAY_MS * 2 ** (attempt - 1));
    }

    try {
      let raw = "";

      if (provider === "openai") {
        raw = await fetchOpenAICompat(
          "https://api.openai.com/v1/chat/completions",
          apiKey,
          OPENAI_MODEL,
          systemPrompt,
          userMessage,
        );
      } else if (provider === "openrouter") {
        raw = await fetchOpenAICompat(
          "https://openrouter.ai/api/v1/chat/completions",
          apiKey,
          OPENROUTER_MODEL,
          systemPrompt,
          userMessage,
        );
      } else {
        const ai = new GoogleGenAI({ apiKey });
        const response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: [
            { role: "user", parts: [{ text: systemPrompt }] },
            {
              role: "model",
              parts: [
                {
                  text: "Understood. I will generate only valid PostgreSQL SELECT statements based on the schema provided.",
                },
              ],
            },
            { role: "user", parts: [{ text: userMessage }] },
          ],
          config: { temperature: TEMPERATURE },
        });
        raw = response.text || "";
      }

      if (!raw) throw new Error("Empty response from AI provider");
      return stripMarkdownFences(raw);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const msg = lastError.message.toLowerCase();
      if (
        msg.includes("api_key_invalid") ||
        msg.includes("401") ||
        msg.includes("unauthorized") ||
        msg.includes("invalid api key") ||
        msg.includes("api key not valid")
      ) {
        throw lastError; // Do not retry on auth failures
      }
    }
  }

  throw lastError ?? new Error("AI request failed after retries");
}

export async function fixSql(
  provider: string,
  apiKey: string,
  originalSql: string,
  errorMessage: string,
  schemaContext: string,
): Promise<string> {
  const prompt = `You previously generated this SQL query:
\`\`\`sql
${originalSql}
\`\`\`

It failed with this error:
${errorMessage}

Here is the database schema for context:
${schemaContext}

Return a corrected SQL SELECT query only — no explanation, no markdown fences.`;

  let raw = "";
  if (provider === "openai") {
    raw = await fetchOpenAICompat(
      "https://api.openai.com/v1/chat/completions",
      apiKey,
      OPENAI_MODEL,
      "You are an expert PostgreSQL developer.",
      prompt,
    );
  } else if (provider === "openrouter") {
    raw = await fetchOpenAICompat(
      "https://openrouter.ai/api/v1/chat/completions",
      apiKey,
      OPENROUTER_MODEL,
      "You are an expert PostgreSQL developer.",
      prompt,
    );
  } else {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { temperature: TEMPERATURE },
    });
    raw = response.text || "";
  }

  if (!raw) throw new Error("Empty response when fixing SQL");
  return stripMarkdownFences(raw);
}
