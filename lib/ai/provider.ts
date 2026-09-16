import { aiEnv } from "@/lib/ai/env";
import { ProviderError, type CompletionResult, type ProviderId } from "@/lib/ai/types";

const DEFAULT_ATTEMPT_TIMEOUT_MS = 10_000;

type Slot = {
  id: ProviderId;
  model: string;
  url: string;
  apiKey: string;
  auth: "bearer" | "x-api-key";
};

function trimSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function chatCompletionsUrl(base: string): string {
  const root = trimSlash(base);
  if (root.endsWith("/chat/completions")) return root;
  if (root.endsWith("/v1")) return `${root}/chat/completions`;
  return `${root}/v1/chat/completions`;
}

function slots(): Slot[] {
  const list: Slot[] = [];
  if (!aiEnv.proxyApiKey) return list;
  const grok: Slot = {
    id: "grok-4.6",
    model: "grok-4.6",
    url: chatCompletionsUrl(aiEnv.grokBaseUrl ?? "https://grok.claude.gg/v1"),
    apiKey: aiEnv.proxyApiKey,
    auth: "bearer",
  };
  const sonnet: Slot = {
    id: "sonnet-4-6",
    model: "sonnet-4-6",
    url: chatCompletionsUrl(aiEnv.claudeProxyBaseUrl ?? "https://app.claude.gg"),
    apiKey: aiEnv.proxyApiKey,
    auth: "x-api-key",
  };
  list.push(grok, sonnet);
  return list;
}

function readContent(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as Record<string, unknown>;
  const choices = root.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
    const message = (choices[0] as Record<string, unknown>).message;
    if (message && typeof message === "object") {
      const content = (message as Record<string, unknown>).content;
      if (typeof content === "string" && content.trim()) return content;
      if (Array.isArray(content)) {
        const text = content
          .map((part) => {
            if (typeof part === "string") return part;
            if (part && typeof part === "object" && "text" in part) {
              const value = (part as { text?: unknown }).text;
              return typeof value === "string" ? value : "";
            }
            return "";
          })
          .join("");
        if (text.trim()) return text;
      }
    }
  }
  const content = root.content;
  if (Array.isArray(content)) {
    const text = content
      .map((part) =>
        part && typeof part === "object" && (part as { type?: string }).type === "text"
          ? String((part as { text?: string }).text ?? "")
          : "",
      )
      .join("");
    if (text.trim()) return text;
  }
  return null;
}

function readUsage(payload: unknown): { inputTokens: number | null; outputTokens: number | null } {
  if (!payload || typeof payload !== "object") {
    return { inputTokens: null, outputTokens: null };
  }
  const usage = (payload as { usage?: Record<string, unknown> }).usage;
  if (!usage) return { inputTokens: null, outputTokens: null };
  const input =
    typeof usage.prompt_tokens === "number"
      ? usage.prompt_tokens
      : typeof usage.input_tokens === "number"
        ? usage.input_tokens
        : null;
  const output =
    typeof usage.completion_tokens === "number"
      ? usage.completion_tokens
      : typeof usage.output_tokens === "number"
        ? usage.output_tokens
        : null;
  return { inputTokens: input, outputTokens: output };
}

async function callSlot(
  slot: Slot,
  input: { system: string; user: string; maxOutputTokens: number; attemptTimeoutMs: number },
): Promise<{ text: string; inputTokens: number | null; outputTokens: number | null } | "timeout" | "fail"> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (slot.auth === "x-api-key") headers["x-api-key"] = slot.apiKey;
  else headers.authorization = `Bearer ${slot.apiKey}`;

  const body: Record<string, unknown> = {
    model: slot.model,
    messages: [
      { role: "system", content: input.system },
      { role: "user", content: input.user },
    ],
    max_tokens: input.maxOutputTokens,
  };
  if (slot.id === "grok-4.6") {
    body.response_format = { type: "json_object" };
  }

  try {
    const response = await fetch(slot.url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(input.attemptTimeoutMs),
    });
    if (!response.ok) {
      console.error(
        JSON.stringify({
          provider: slot.id,
          http_status: response.status,
          outcome: "fail",
        }),
      );
      return "fail";
    }
    const payload: unknown = await response.json();
    const text = readContent(payload);
    if (!text) return "fail";
    return { text, ...readUsage(payload) };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      console.error(JSON.stringify({ provider: slot.id, outcome: "timeout" }));
      return "timeout";
    }
    console.error(JSON.stringify({ provider: slot.id, outcome: "fail", error: name }));
    return "fail";
  }
}

export async function complete(input: {
  system: string;
  user: string;
  maxOutputTokens: number;
  attemptTimeoutMs?: number;
}): Promise<CompletionResult> {
  const chain = slots();
  if (chain.length === 0) throw new ProviderError("not_configured");

  const timed_out: ProviderId[] = [];
  let attempts = 0;
  const attemptTimeoutMs = input.attemptTimeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS;

  for (const slot of chain) {
    attempts += 1;
    const result = await callSlot(slot, { ...input, attemptTimeoutMs });
    if (result === "timeout") {
      timed_out.push(slot.id);
      continue;
    }
    if (result === "fail") continue;
    return {
      ...result,
      provider: slot.id,
      model: slot.model,
      attempts: attempts as 1 | 2,
      timed_out,
    };
  }

  throw new ProviderError("provider_error");
}

export function estimateCostUsd(
  _provider: ProviderId,
  _inputTokens: number | null,
  _outputTokens: number | null,
): string {
  return "unknown (third-party proxy)";
}
