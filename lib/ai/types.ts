export type ProviderId = "grok-4.6" | "sonnet-4-6";

export type BrandTone = "direct" | "playful" | "premium";

export type GenerateErrorCode =
  | "missing_name"
  | "invalid_tone"
  | "invalid_output"
  | "provider_error"
  | "timeout"
  | "rate_limited"
  | "not_configured"
  | "limit_reached"
  | "demo_limit"
  | "demo_unavailable";

export const GENERATE_MESSAGES: Record<GenerateErrorCode, string> = {
  missing_name: "Add a product name, then try Generate posts.",
  invalid_tone: "Choose Direct, Playful, or Premium, then try Generate posts.",
  invalid_output: "The posts could not be written in a usable form. Try Generate posts again.",
  provider_error: "Posts could not be written right now. Try Generate posts again in a minute.",
  timeout:
    "Writing posts took too long. Try Generate posts again, or shorten the product description.",
  rate_limited:
    "Too many Generate posts attempts from this network. Wait an hour, or enter less frequent runs.",
  not_configured:
    "Posts cannot be written until the shop is connected. Enter details and try again later.",
  limit_reached: "You have used your 3 free generations. Open Pricing to subscribe.",
  demo_limit: "You've already tried the demo today. Sign up to keep generating.",
  demo_unavailable:
    "The demo cannot run right now. Sign up to generate posts, or try again later.",
};

export const LIMIT_MESSAGES: Record<"free" | "starter" | "inactive", string> = {
  free: "You have used your 3 free generations. Open Pricing to subscribe.",
  starter:
    "You have used this month’s 30 generations on Starter. Open Pricing for Pro, or wait until the next period.",
  inactive: "This plan is not active. Open Pricing to subscribe again.",
};

export const GENERATE_STATUS: Record<GenerateErrorCode, number> = {
  missing_name: 400,
  invalid_tone: 400,
  invalid_output: 422,
  provider_error: 502,
  timeout: 504,
  rate_limited: 429,
  not_configured: 503,
  limit_reached: 403,
  demo_limit: 403,
  demo_unavailable: 503,
};

export type CompletionResult = {
  text: string;
  inputTokens: number | null;
  outputTokens: number | null;
  provider: ProviderId;
  model: string;
  attempts: 1 | 2;
  timed_out: ProviderId[];
};

export class GenerateError extends Error {
  constructor(public readonly code: GenerateErrorCode) {
    super(GENERATE_MESSAGES[code]);
    this.name = "GenerateError";
  }
}

export class ProviderError extends GenerateError {
  constructor(code: "not_configured" | "provider_error" | "timeout" = "provider_error") {
    super(code);
  }
}
