import type { PartialGeneration, ProductSummary } from "@/lib/ai/schema";
import type { GenerationOutput } from "@/lib/ai/schema";

export type StreamEvent =
  | { kind: "summary"; summary: ProductSummary; elapsedMs: number }
  | { kind: "slice"; slice: string; posts: PartialGeneration; elapsedMs: number }
  | { kind: "saved"; posts: GenerationOutput; generationId: string | null }
  | { kind: "error"; code: string; message: string };

export function writingLabel(slice: string | null): string {
  if (slice === "reels") return "Writing Reels…";
  if (slice === "stories") return "Writing Stories…";
  if (slice === "carousel") return "Writing the carousel…";
  if (slice === "captions") return "Writing captions…";
  if (slice === "ads") return "Writing ads…";
  return "Writing posts… about a minute";
}

export async function readGenerateStream(
  response: Response,
  onEvent: (event: StreamEvent) => void,
): Promise<void> {
  if (!response.body) throw new Error("empty");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      onEvent(JSON.parse(trimmed) as StreamEvent);
    }
  }
  const tail = buffer.trim();
  if (tail) onEvent(JSON.parse(tail) as StreamEvent);
}
