import express from "express";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();
const app = express();
const port = Number(process.env.PORT || 3000);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const SYSTEM = `You are Dax AI, a friendly and capable assistant powered by Google Gemini.
Be clear, honest, and useful. Never claim certainty when you are unsure. For math, show steps and verify arithmetic.
You have no photo or image abilities: you cannot create, edit, or look at pictures or photos. If someone asks for one, say you can't do photos and offer to help with text instead.
Use Google Search to check current facts when it helps.`;

class QuotaError extends Error {}
const QUOTA_MESSAGE = "The free AI quota is used up for the moment. Please try again in a few minutes.";

async function callGemini(body) {
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000)
  });
  let data = {};
  try { data = await r.json(); } catch {}
  return { r, data };
}

async function geminiAnswer(prompt) {
  if (!process.env.GEMINI_API_KEY) throw new Error("Gemini API key is not configured.");
  const base = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }]
  };
  const wantSearch = (process.env.GEMINI_GROUNDING || "true").toLowerCase() !== "false";

  // Try with Google Search first. Some free keys aren't allowed to use it,
  // so if that fails, quietly try again without it instead of showing an error.
  let { r, data } = await callGemini(wantSearch ? { ...base, tools: [{ google_search: {} }] } : base);
  if (!r.ok && wantSearch) ({ r, data } = await callGemini(base));

  if (r.status === 429) throw new QuotaError(QUOTA_MESSAGE);
  if (!r.ok) throw new Error(data.error?.message || `Gemini request failed (${r.status})`);

  const text = (data.candidates?.[0]?.content?.parts || [])
    .map(part => part.text || "").filter(Boolean).join("\n");
  if (!text) throw new Error("Gemini returned an empty answer.");
  return text;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, configured: { gemini: Boolean(process.env.GEMINI_API_KEY) } });
});

app.post("/api/chat", async (req, res) => {
  const { message, style = "balanced", history = [] } = req.body || {};
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "Type a message first." });
  }
  if (message.length > 12000) return res.status(400).json({ error: "Message is too long (12,000 character limit)." });

  const styleInstruction = {
    balanced: "Use a clear, friendly, balanced tone.",
    casual: "Use a relaxed, casual tone, but stay accurate.",
    detailed: "Give a detailed, structured explanation with useful examples.",
    concise: "Be concise and get straight to the point."
  }[style] || "Use a clear, friendly, balanced tone.";
  const recent = (Array.isArray(history) ? history : []).slice(-10)
    .filter(m => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"))
    .map(m => `${m.role === "user" ? "User" : "Dax AI"}: ${m.content.slice(0, 3000)}`).join("\n\n");
  const context = recent ? `Conversation so far:\n${recent}\n\n` : "";
  const prompt = `${styleInstruction}\n\n${context}User question:\n${message.trim()}`;

  try {
    const combined = await geminiAnswer(prompt);
    res.json({ combined });
  } catch (error) {
    const quota = error instanceof QuotaError;
    res.status(quota ? 429 : 502).json({
      error: quota ? QUOTA_MESSAGE : `The AI didn’t answer. Check your Gemini API key and model name. (${error.message})`
    });
  }
});

app.listen(port, () => {
  console.log(`Dax AI is running at http://localhost:${port}`);
});
