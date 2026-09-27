import { complete } from "@/lib/ai/provider";
import { ProviderError } from "@/lib/ai/types";

const BANNED = ["revolutionary", "game-changer", "game changer"];

export type Draft = { title: string; body: string };

function parseJson(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function scoreRelevance(input: {
  name: string;
  description: string;
}): Promise<{ score: number; reason: string } | null> {
  try {
    const result = await complete({
      system:
        'You score communities for a product that writes social captions for online store owners. Reply with JSON only: {"score": number 0-30, "reason": one sentence}.',
      user: `Is this community made up of people who sell products online (e-commerce sellers)? Give 0-30.\nName: ${input.name}\nDescription: ${input.description.slice(0, 800)}`,
      maxOutputTokens: 120,
    });
    const parsed = parseJson(result.text);
    const score = Number(parsed?.score);
    if (!Number.isFinite(score)) return null;
    return { score: Math.max(0, Math.min(30, Math.round(score))), reason: String(parsed?.reason ?? "") };
  } catch (err) {
    if (err instanceof ProviderError && err.code === "not_configured") return null;
    throw err;
  }
}

const DRAFT_RULES = `Write a post for a seller audience. Plain language, no hype, no emoji, no fake statistics. Never use the words "revolutionary" or "game-changer". Reply with JSON only: {"title": string, "body": string}.`;

export async function draftForChannel(input: {
  name: string;
  rulesText: string;
  allowedFormat: string | null;
  description: string;
}): Promise<Draft | null> {
  const format = input.allowedFormat
    ? `The community allows promotion only inside "${input.allowedFormat}". Write the post so it fits that format.`
    : "Write a contribution that stands on its own even if promotion is restricted.";
  try {
    const result = await complete({
      system: DRAFT_RULES,
      user: `${format}\nCommunity: ${input.name}\nAbout: ${input.description.slice(0, 400)}\nRules:\n${input.rulesText.slice(0, 1200)}\nProduct: Skupost writes social media captions for online stores from a product link.`,
      maxOutputTokens: 500,
    });
    return cleanDraft(parseJson(result.text));
  } catch (err) {
    if (err instanceof ProviderError && err.code === "not_configured") return null;
    throw err;
  }
}

export async function draftForOpportunity(input: {
  title: string;
  body: string;
  subreddit: string;
}): Promise<Draft | null> {
  try {
    const result = await complete({
      system: DRAFT_RULES,
      user: `Someone asked a question in r/${input.subreddit}. First write a genuinely useful answer to their question. Mention Skupost in one sentence at the very end, and only if it actually fits the question. Otherwise leave it out.\nQuestion title: ${input.title}\nQuestion body: ${input.body.slice(0, 1200)}`,
      maxOutputTokens: 600,
    });
    return cleanDraft(parseJson(result.text));
  } catch (err) {
    if (err instanceof ProviderError && err.code === "not_configured") return null;
    throw err;
  }
}

function cleanDraft(parsed: Record<string, unknown> | null): Draft | null {
  if (!parsed) return null;
  const title = String(parsed.title ?? "").trim();
  const body = String(parsed.body ?? "").trim();
  if (!title || !body) return null;
  const lowered = `${title} ${body}`.toLowerCase();
  if (BANNED.some((word) => lowered.includes(word))) return null;
  return { title, body };
}
