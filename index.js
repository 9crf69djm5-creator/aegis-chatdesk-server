/**
 * Aegis ChatDesk Proxy (Groq)
 *
 * Stores GROQ_API_KEY safely on the server (environment variable).
 * Desktop app calls this server, server calls Groq.
 *
 * Required env:
 *   GROQ_API_KEY=...
 *
 * Optional env:
 *   PORT=3000
 *   GROQ_MODEL=llama-3.1-70b-versatile
 *   RATE_LIMIT_WINDOW_MS=60000
 *   RATE_LIMIT_MAX=20
 *
 * Optional simple shared token gate (not perfect security, but helps reduce drive-by abuse):
 *   APP_AUTH_TOKEN=some-long-random-string
 *   If set, clients must send header: Authorization: Bearer <token>
 */
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();

app.use(helmet());
app.use(cors({
  origin: true, // allow desktop app + browser for testing; tighten later if you want
  credentials: false
}));
app.use(express.json({ limit: "1mb" }));

const WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000);
const MAX = Number(process.env.RATE_LIMIT_MAX || 20);

app.use(rateLimit({
  windowMs: WINDOW_MS,
  max: MAX,
  standardHeaders: true,
  legacyHeaders: false
}));

app.get("/", (_req, res) => {
  res.json({ ok: true, name: "Aegis ChatDesk Proxy", provider: "groq", time: new Date().toISOString() });
});

function requireAuth(req, res) {
  const token = (process.env.APP_AUTH_TOKEN || "").trim();
  if (!token) return true; // auth disabled

  const h = (req.headers.authorization || "").trim();
  if (!h.startsWith("Bearer ")) {
    res.status(401).json({ ok: false, error: "Missing Authorization: Bearer <token>" });
    return false;
  }
  const got = h.slice("Bearer ".length).trim();
  if (got !== token) {
    res.status(403).json({ ok: false, error: "Invalid token" });
    return false;
  }
  return true;
}

function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (obj && Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k];
  return out;
}

app.post("/v1/chat", async (req, res) => {
  if (!requireAuth(req, res)) return;

  const apiKey = (process.env.GROQ_API_KEY || "").trim();
  if (!apiKey) return res.status(500).json({ ok: false, error: "Server missing GROQ_API_KEY env var" });

  const model = (req.body?.model || process.env.GROQ_MODEL || "llama-3.1-70b-versatile").trim();
  const messages = Array.isArray(req.body?.messages) ? req.body.messages : null;
  const temperature = Number.isFinite(req.body?.temperature) ? req.body.temperature : 0.7;
  const max_tokens = Number.isFinite(req.body?.max_tokens) ? req.body.max_tokens : 800;

  if (!messages || !messages.length) {
    return res.status(400).json({ ok: false, error: "messages[] required" });
  }

  const payload = {
    model,
    messages,
    temperature,
    max_tokens
  };

  try {
    const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const text = await groqRes.text();
    if (!groqRes.ok) {
      return res.status(groqRes.status).json({ ok: false, error: text });
    }

    const data = JSON.parse(text);
    const out = data?.choices?.[0]?.message?.content || "";
    return res.json({
      ok: true,
      text: out,
      usage: data.usage || null,
      model: data.model || model
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e?.message || String(e) });
  }
});

// Optional: return server config hints (no secrets)
app.get("/v1/info", (_req, res) => {
  res.json({
    ok: true,
    provider: "groq",
    defaultModel: (process.env.GROQ_MODEL || "llama-3.1-70b-versatile"),
    rateLimit: { windowMs: WINDOW_MS, max: MAX },
    authEnabled: Boolean((process.env.APP_AUTH_TOKEN || "").trim())
  });
});

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
  console.log(`Aegis ChatDesk Proxy listening on :${PORT}`);
});
