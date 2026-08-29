export type ProviderId = "grok-4.6-high" | "sonnet-4-6" | "gpt-5-nano";

export type CompletionResult = {
  text: string;
  inputTokens: number | null;
  outputTokens: number | null;
  provider: ProviderId;
  model: string;
  attempts: 1 | 2 | 3;
  timed_out: ProviderId[];
};

export class ProviderError extends Error {
  constructor(
    message: "not_configured" | "provider_error" | "timeout",
    public readonly code: "not_configured" | "provider_error" | "timeout" = message,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
