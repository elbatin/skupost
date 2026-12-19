import { aiEnv } from "@/lib/ai/env";
import { captureRouteWarning } from "@/lib/sentry";
import { ProviderError, type CompletionResult, type ProviderId } from "@/lib/ai/types";

const DEFAULT_ATTEMPT_TIMEOUT_MS = 10_000;

type Slot = {
  id: ProviderId;
  model: string;
  url: string;
  apiKey: string;
  auth: "bearer" | "x-api-key";
  wire: "openai" | "anthropic";
  role: "proxy" | "fallback";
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

function proxySlots(): Slot[] {
  if (!aiEnv.proxyApiKey) return [];
  const grok: Slot = {
    id: "grok-4.6",
    model: "grok-4.6",
    url: chatCompletionsUrl(aiEnv.grokBaseUrl ?? "https://grok.claude.gg/v1"),
    apiKey: aiEnv.proxyApiKey,
    auth: "bearer",
    wire: "openai",
    role: "proxy",
  };
  const sonnet: Slot = {
    id: "sonnet-4-6",
    model: "sonnet-4-6",
    url: chatCompletionsUrl(aiEnv.claudeProxyBaseUrl ?? "https://app.claude.gg"),
    apiKey: aiEnv.proxyApiKey,
    auth: "x-api-key",
    wire: "openai",
    role: "proxy",
  };
  return [grok, sonnet];
}

function fallbackSlot(): Slot | null {
  const provider = aiEnv.fallbackProvider?.toLowerCase();
  const apiKey = aiEnv.fallbackApiKey;
  const model = aiEnv.fallbackModel;
  if (!provider || !apiKey || !model) return null;

  if (provider === "anthropic" || provider === "claude") {
    return {
      id: "fallback:anthropic",
      model,
      url: "https://api.anthropic.com/v1/messages",
      apiKey,
      auth: "x-api-key",
      wire: "anthropic",
      role: "fallback",
    };
  }
  if (provider === "openai") {
    return {
      id: "fallback:openai",
      model,
      url: "https://api.openai.com/v1/chat/completions",
      apiKey,
      auth: "bearer",
      wire: "openai",
      role: "fallback",
    };
  }
  if (provider === "xai" || provider === "grok") {
    return {
      id: "fallback:xai",
      model,
      url: "https://api.x.ai/v1/chat/completions",
      apiKey,
      auth: "bearer",
      wire: "openai",
      role: "fallback",
    };
  }

  console.error(JSON.stringify({ provider: "fallback", outcome: "skipped", reason: "unknown_provider" }));
  return null;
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
  let body: Record<string, unknown>;
  if (slot.wire === "anthropic") {
    headers["x-api-key"] = slot.apiKey;
    headers["anthropic-version"] = "2023-06-01";
    body = {
      model: slot.model,
      max_tokens: input.maxOutputTokens,
      system: input.system,
      messages: [{ role: "user", content: input.user }],
    };
  } else {
    if (slot.auth === "x-api-key") headers["x-api-key"] = slot.apiKey;
    else headers.authorization = `Bearer ${slot.apiKey}`;
    body = {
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
  const proxy = proxySlots();
  const fallback = fallbackSlot();
  const chain = fallback ? [...proxy, fallback] : proxy;
  if (chain.length === 0) throw new ProviderError("not_configured");

  const timed_out: ProviderId[] = [];
  let attempts = 0;
  let proxyFailures = 0;
  const attemptTimeoutMs = input.attemptTimeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS;

  for (const slot of chain) {
    if (slot.role === "fallback" && proxy.length > 0 && proxyFailures >= proxy.length) {
      captureRouteWarning("ai_fallback", {
        fallback_provider: slot.id,
        fallback_model: slot.model,
        timed_out,
      });
    }
    attempts += 1;
    const result = await callSlot(slot, { ...input, attemptTimeoutMs });
    if (result === "timeout") {
      timed_out.push(slot.id);
      if (slot.role === "proxy") proxyFailures += 1;
      continue;
    }
    if (result === "fail") {
      if (slot.role === "proxy") proxyFailures += 1;
      continue;
    }
    return {
      ...result,
      provider: slot.id,
      model: slot.model,
      attempts,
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
