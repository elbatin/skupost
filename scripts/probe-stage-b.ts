import { readFileSync } from "node:fs";
import { stageBSystem, stageBUser } from "../lib/ai/prompts.ts";
import type { ProductDraft } from "../lib/extract/types.ts";
import type { StageAResult } from "../lib/ai/schema.ts";

function loadEnvLocal(): Record<string, string> {
  const env: Record<string, string> = {};
  const text = readFileSync(".env.local", "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const eq = trimmed.indexOf("=");
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    env[key] = value;
  }
  return env;
}

const product: ProductDraft = {
  title: "MacBook Air",
  description: "Lightweight laptop with the M5 chip and all-day battery.",
  price: "1299",
  currency: "USD",
  image_url: null,
  brand: "Apple",
};

const stageA: StageAResult = {
  audience: "US professionals and students who want a light laptop that lasts a full workday.",
  angles: [
    "All-day battery without carrying a charger",
    "Thin enough for a crowded commute",
    "M5 chip for writing, calls, and light creative work",
  ],
  objections: [
    "It costs more than a Windows ultraportable",
    "Ports are limited without a dongle",
    "Not meant for heavy video rendering",
  ],
};

const args = process.argv.slice(2).filter((arg) => arg !== "--full");
const full = process.argv.includes("--full");
const target = args[0] === "sonnet" ? "sonnet" : "grok";

const env = loadEnvLocal();
const key = env.PROXY_API_KEY;
if (!key) {
  console.error("PROXY_API_KEY missing");
  process.exit(1);
}

const url =
  target === "sonnet"
    ? "https://app.claude.gg/v1/chat/completions"
    : "https://grok.claude.gg/v1/chat/completions";
const model = target === "sonnet" ? "sonnet-4-6" : (args[1] ?? "grok-4.6-high");
const headers: Record<string, string> = { "content-type": "application/json" };
if (target === "sonnet") headers["x-api-key"] = key;
else headers.authorization = `Bearer ${key}`;

const body = {
  model,
  messages: [
    { role: "system", content: stageBSystem("direct") },
    { role: "user", content: stageBUser(product, stageA) },
  ],
  max_tokens: 3500,
  response_format: { type: "json_object" },
};

async function main() {
  const started = Date.now();
  console.log(`${target} ${model} start`, new Date(started).toISOString());

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  const ended = Date.now();
  const seconds = (ended - started) / 1000;
  const text = await response.text();
  console.log(`${target} ${model} end`, new Date(ended).toISOString());
  console.log(`${target} ${model} seconds`, seconds.toFixed(2));
  console.log(`${target} ${model} status`, response.status);
  console.log(`${target} ${model} body_bytes`, text.length);
  if (!full) {
    console.log(`${target} ${model} body_head`, text.slice(0, 180).replace(/\s+/g, " "));
    return;
  }
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    console.log(`${target} ${model} full_raw`, text);
    return;
  }
  const content =
    payload &&
    typeof payload === "object" &&
    Array.isArray((payload as { choices?: { message?: { content?: unknown } }[] }).choices)
      ? (payload as { choices: { message?: { content?: unknown } }[] }).choices[0]?.message
          ?.content
      : null;
  const inner = typeof content === "string" ? content : JSON.stringify(payload);
  try {
    console.log(`${target} ${model} full`);
    console.log(JSON.stringify(JSON.parse(inner), null, 2));
  } catch {
    console.log(`${target} ${model} full_text`);
    console.log(inner);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
