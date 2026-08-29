import { complete, estimateCostUsd } from "@/lib/ai/provider";
import { ProviderError, type CompletionResult } from "@/lib/ai/types";

const RUN_TIMEOUT_MS = 60_000;

export async function runCompletion(input: {
  stage: "A" | "B";
  system: string;
  user: string;
  maxOutputTokens: number;
}): Promise<CompletionResult> {
  const result = await complete({
    system: input.system,
    user: input.user,
    maxOutputTokens: input.maxOutputTokens,
  });

  console.info(
    JSON.stringify({
      stage: input.stage,
      provider: result.provider,
      model: result.model,
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
      estimated_cost_usd: estimateCostUsd(
        result.provider,
        result.inputTokens,
        result.outputTokens,
      ),
      attempts: result.attempts,
      timed_out: result.timed_out,
    }),
  );

  return result;
}

export async function withGenerationTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ProviderError("timeout")), RUN_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
