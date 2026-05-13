require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

const app = express();

const PORT = Number(process.env.PORT || 10000);
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";
const OPENAI_BASE_URL = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
const DEFAULT_SYSTEM_PROMPT =
  process.env.SYSTEM_PROMPT ||
  "You are a helpful AI assistant for a Unity game. Keep answers concise, safe, and useful.";
const MAX_BODY_BYTES = process.env.MAX_BODY_BYTES || "1mb";

const allowedOrigins = (process.env.CORS_ORIGIN || "*")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("Origin is not allowed by CORS"));
    },
  })
);
app.use(express.json({ limit: MAX_BODY_BYTES }));
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/", (_req, res) => {
  res.json({
    name: "Unity AI Builder Server",
    status: "online",
    endpoints: {
      health: "GET /health",
      generate: "POST /api/generate",
    },
  });
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "unity-ai-builder-server",
    model: OPENAI_MODEL,
    timestamp: new Date().toISOString(),
  });
});

app.post("/api/generate", async (req, res, next) => {
  try {
    if (!OPENAI_API_KEY) {
      res.status(500).json({
        error: "Server is missing OPENAI_API_KEY.",
      });
      return;
    }

    const {
      prompt,
      input,
      messages,
      system,
      model,
      temperature,
      max_output_tokens,
    } = req.body || {};

    const userInput = buildInput({ prompt, input, messages });

    if (!userInput) {
      res.status(400).json({
        error: "Request must include prompt, input, or messages.",
      });
      return;
    }

    const responseBody = {
      model: model || OPENAI_MODEL,
      input: userInput,
      instructions: system || DEFAULT_SYSTEM_PROMPT,
    };

    if (Number.isFinite(Number(max_output_tokens))) {
      responseBody.max_output_tokens = Number(max_output_tokens);
    }

    if (Number.isFinite(Number(temperature))) {
      responseBody.temperature = Number(temperature);
    }

    const openAiResponse = await fetch(`${OPENAI_BASE_URL}/responses`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(responseBody),
    });

    const data = await openAiResponse.json().catch(() => ({}));

    if (!openAiResponse.ok) {
      res.status(openAiResponse.status).json({
        error: data.error?.message || "OpenAI request failed.",
        details: data.error || data,
      });
      return;
    }

    res.json({
      text: extractOutputText(data),
      id: data.id,
      model: data.model,
      usage: data.usage,
      raw: process.env.INCLUDE_RAW_OPENAI_RESPONSE === "true" ? data : undefined,
    });
  } catch (error) {
    next(error);
  }
});

app.use((req, res) => {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use((error, _req, res, _next) => {
  const status = error.message === "Origin is not allowed by CORS" ? 403 : 500;

  res.status(status).json({
    error: status === 403 ? error.message : "Internal server error.",
  });
});

app.listen(PORT, () => {
  console.log(`Unity AI Builder server listening on port ${PORT}`);
});

function buildInput({ prompt, input, messages }) {
  if (typeof input === "string" && input.trim()) {
    return input.trim();
  }

  if (typeof prompt === "string" && prompt.trim()) {
    return prompt.trim();
  }

  if (Array.isArray(messages) && messages.length > 0) {
    return messages
      .filter((message) => message && typeof message.content === "string")
      .map((message) => ({
        role: ["developer", "system", "assistant", "user"].includes(message.role)
          ? message.role
          : "user",
        content: message.content,
      }));
  }

  return null;
}

function extractOutputText(response) {
  if (typeof response.output_text === "string") {
    return response.output_text;
  }

  if (!Array.isArray(response.output)) {
    return "";
  }

  return response.output
    .flatMap((item) => (Array.isArray(item.content) ? item.content : []))
    .filter((content) => content.type === "output_text" && typeof content.text === "string")
    .map((content) => content.text)
    .join("\n")
    .trim();
}
