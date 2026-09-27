import { complete } from "@/lib/ai/provider";
import { ProviderError } from "@/lib/ai/types";

const BANNED = ["revolutionary", "game-changer", "game changer"];

export type Draft = { title: string; body: string };

export type DirectoryCopy = {
  toolName: string;
  tagline: string;
  shortDescription: string;
  longDescription: string;
  category: string;
  tags: string[];
  makersComment: string | null;
};

const SKUPOST_BRIEF =
  "Skupost writes social media captions for online stores from a product link. Seller audience, plain language, no hype, no emoji, no fake statistics, never the words revolutionary or game-changer.";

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

export async function draftForDirectory(input: { name: string; note: string }): Promise<DirectoryCopy | null> {
  const wantsComment = /product hunt/i.test(input.name);
  try {
    const result = await complete({
      system: `You fill out a directory submission form for a product. Reply with JSON only: {"toolName": string, "tagline": string max 60 chars, "shortDescription": string max 160 chars, "longDescription": string max 500 chars, "category": string, "tags": array of exactly 5 short strings${wantsComment ? ', "makersComment": string, the maker\'s first comment' : ""}}. ${SKUPOST_BRIEF}`,
      user: `Directory: ${input.name}\nNotes: ${input.note}`,
      maxOutputTokens: 700,
    });
    const parsed = parseJson(result.text);
    if (!parsed) return null;
    const tagline = String(parsed.tagline ?? "").slice(0, 60);
    const shortDescription = String(parsed.shortDescription ?? "").slice(0, 160);
    const longDescription = String(parsed.longDescription ?? "").slice(0, 500);
    if (!tagline || !shortDescription) return null;
    const tags = Array.isArray(parsed.tags) ? parsed.tags.map((t) => String(t)).slice(0, 5) : [];
    return {
      toolName: String(parsed.toolName ?? "Skupost"),
      tagline,
      shortDescription,
      longDescription,
      category: String(parsed.category ?? ""),
      tags,
      makersComment: wantsComment ? String(parsed.makersComment ?? "") : null,
    };
  } catch (err) {
    if (err instanceof ProviderError && err.code === "not_configured") return null;
    throw err;
  }
}

export type InstagramDrafts = { comment: string; dm: string };

export async function draftForInstagram(input: { caption: string; hashtag: string }): Promise<InstagramDrafts | null> {
  try {
    const result = await complete({
      system: `Reply with JSON only: {"comment": string, "dm": string}. "comment" is a natural, useful comment on the post: a real observation about the product, not an advertisement. "dm" is a single short paragraph. ${SKUPOST_BRIEF} Mention Skupost only if it genuinely fits, and never in the comment.`,
      user: `Hashtag: #${input.hashtag}\nPost caption:\n${input.caption.slice(0, 800)}`,
      maxOutputTokens: 400,
    });
    const parsed = parseJson(result.text);
    const comment = String(parsed?.comment ?? "").trim();
    const dm = String(parsed?.dm ?? "").trim();
    if (!comment || !dm) return null;
    return { comment, dm };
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
