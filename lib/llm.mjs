// LLM provider abstraction. Default: Ollama (local, free, no daily limit). Optional: Groq.
// Set LLM_PROVIDER=ollama|groq in .env. Ollama needs no key and never rate-limits.
import { loadEnv } from "../config.mjs";

const env = loadEnv();
const PROVIDER = (env.LLM_PROVIDER || "gemini").toLowerCase();
const OLLAMA_HOST = env.OLLAMA_HOST || "http://localhost:11434";
const OLLAMA_MODEL = env.OLLAMA_MODEL || "qwen2.5:3b";
const GROQ_MODEL = env.GROQ_MODEL || "llama-3.1-8b-instant";
const GEMINI_MODEL = env.GEMINI_MODEL || "gemini-2.0-flash-lite";

// Google Gemini free tier — online, free, generous daily quota, good Urdu. Key from aistudio.google.com.
async function callGemini(prompt, maxTokens) {
  const key = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, maxOutputTokens: maxTokens },
        }),
        signal: AbortSignal.timeout(30000),
      }
    );
    if (!res.ok) return null;
    const d = await res.json();
    return d.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? null;
  } catch { return null; }
}

async function callOllama(prompt, maxTokens) {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [{ role: "user", content: prompt }],
        stream: false,
        options: { temperature: 0, num_predict: maxTokens },
      }),
      signal: AbortSignal.timeout(60000), // local model can be slow on first load
    });
    if (!res.ok) return null;
    const d = await res.json();
    return d.message?.content?.trim() ?? null;
  } catch { return null; }
}

async function callGroqProvider(prompt, maxTokens) {
  const key = env.GROQ_API_KEY || process.env.GROQ_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [{ role: "user", content: prompt }],
        max_tokens: maxTokens,
        temperature: 0,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const d = await res.json();
    return d.choices?.[0]?.message?.content?.trim() ?? null;
  } catch { return null; }
}

// Single entry point used by gate.mjs + select.mjs.
export async function callLLM(prompt, maxTokens = 60) {
  if (PROVIDER === "groq") return callGroqProvider(prompt, maxTokens);
  if (PROVIDER === "ollama") return callOllama(prompt, maxTokens);
  return callGemini(prompt, maxTokens); // default
}
