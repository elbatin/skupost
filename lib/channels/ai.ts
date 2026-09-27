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

export const SKUPOST_FACTS =
  "Paste one product link, get a week of posts: 3 Reels scripts, 1 carousel, 5 Stories, 2 captions (Instagram and TikTok), 2 ads. Text only. Starter is $29/mo, first month $23.20 with code LAUNCH20.";

export function fitSentences(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const slice = clean.slice(0, max + 1);
  const lastStop = Math.max(slice.lastIndexOf("."), slice.lastIndexOf("!"), slice.lastIndexOf("?"));
  if (lastStop > 0) return slice.slice(0, lastStop + 1).trim();
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > 0 ? slice.slice(0, lastSpace) : slice.slice(0, max)).trim();
}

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

export async function draftForSeed(input: {
  name: string;
  promo: "allowed" | "feedback-thread-only" | "no-promo";
  allowedThread: string | null;
  note: string;
}): Promise<Draft | null> {
  const stance =
    input.promo === "no-promo"
      ? "This community bans promotion. Write a post that starts a genuine question or discussion a seller would want to answer. Do not mention Skupost at all unless the framing is 'only if someone asks', and even then keep it to one sentence at the end marked as optional."
      : input.promo === "feedback-thread-only"
        ? `Promotion is only allowed inside "${input.allowedThread ?? "the feedback thread"}". Write the post for that thread.`
        : "Promotion is allowed. Still lead with the useful part.";
  try {
    const result = await complete({
      system: DRAFT_RULES,
      user: `${stance}\nCommunity: ${input.name}\nNotes: ${input.note}\n${SKUPOST_FACTS}`,
      maxOutputTokens: 500,
    });
    return cleanDraft(parseJson(result.text));
  } catch (err) {
    if (err instanceof ProviderError && err.code === "not_configured") return null;
    throw err;
  }
}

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
      system: `You fill out a directory submission form for a product. Reply with JSON only: {"toolName": string, "tagline": string max 60 chars, "shortDescription": string max 160 chars, "longDescription": string, "category": string, "tags": array of exactly 5 short strings${wantsComment ? ', "makersComment": string, the maker\'s first comment' : ""}}. Center the tagline and both descriptions on one idea: one product link becomes a full week of content. Do not describe it as only a caption generator. End every description on a complete sentence. ${SKUPOST_BRIEF} Product facts: ${SKUPOST_FACTS}`,
      user: `Directory: ${input.name}\nNotes: ${input.note}`,
      maxOutputTokens: 700,
    });
    const parsed = parseJson(result.text);
    if (!parsed) return null;
    const tagline = fitSentences(String(parsed.tagline ?? ""), 60);
    const shortDescription = fitSentences(String(parsed.shortDescription ?? ""), 160);
    const longDescription = fitSentences(String(parsed.longDescription ?? ""), 500);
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

export type ShowHnCopy = { title: string; firstComment: string };

export async function draftShowHn(): Promise<ShowHnCopy | null> {
  try {
    const result = await complete({
      system: `Reply with JSON only: {"title": string, "firstComment": string}. "title" is a Hacker News submission title that starts with "Show HN:" and stays under 80 characters. "firstComment" is the maker's first comment: what it does, how it works, what it costs. ${SKUPOST_BRIEF} Facts: ${SKUPOST_FACTS}`,
      user: "Write the Show HN submission for Skupost.",
      maxOutputTokens: 500,
    });
    const parsed = parseJson(result.text);
    let title = String(parsed?.title ?? "").trim();
    if (!title) return null;
    if (!/^show hn:/i.test(title)) title = `Show HN: ${title}`;
    title = fitSentences(title, 80);
    const firstComment = String(parsed?.firstComment ?? "").trim();
    if (!firstComment) return null;
    return { title, firstComment };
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

export type IgHashtagPack = {
  hashtag: string;
  url: string;
  comments: [string, string, string];
  dm: string;
  reelIdea: string;
  reelCaption: string;
};

export async function draftHashtagPack(hashtag: string): Promise<IgHashtagPack | null> {
  try {
    const result = await complete({
      system: `Reply with JSON only: {"comments": [string, string, string], "dm": string, "reelIdea": string, "reelCaption": string}. The three comments are distinct observations a seller could leave on a post under this hashtag. Each names something specific about the product or photo, none is an advertisement, none mentions Skupost. "dm" is one short paragraph. "reelIdea" is one Reel concept for the @skupost account built around this hashtag, and "reelCaption" is its caption. ${SKUPOST_BRIEF} ${SKUPOST_FACTS}`,
      user: `Hashtag: #${hashtag}`,
      maxOutputTokens: 600,
    });
    const parsed = parseJson(result.text);
    const comments = Array.isArray(parsed?.comments) ? parsed.comments.map((c) => String(c).trim()) : [];
    if (comments.length < 3 || comments.some((c) => !c)) return null;
    const dm = String(parsed?.dm ?? "").trim();
    const reelIdea = String(parsed?.reelIdea ?? "").trim();
    const reelCaption = String(parsed?.reelCaption ?? "").trim();
    if (!dm || !reelIdea || !reelCaption) return null;
    return {
      hashtag,
      url: `https://www.instagram.com/explore/tags/${hashtag}/`,
      comments: [comments[0], comments[1], comments[2]],
      dm,
      reelIdea,
      reelCaption,
    };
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
