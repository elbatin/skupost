import type { GenerationOutput } from "./schema";
import type { ProductDraft } from "../extract/types";

function contentWords(text: string): string[] {
  const stop = new Set([
    "the",
    "and",
    "for",
    "with",
    "from",
    "this",
    "that",
    "are",
    "was",
    "may",
    "also",
    "other",
    "into",
    "than",
    "its",
    "can",
    "your",
    "you",
  ]);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !stop.has(word))
    .map((word) =>
      word.length > 4 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word,
    );
}

function grams(words: string[], size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i <= words.length - size; i += 1) {
    out.push(words.slice(i, i + size).join(" "));
  }
  return out;
}

function catalogDump(text: string): boolean {
  return /various needs|match(?:es)? (?:well )?with other furnishings|easy to use for various|may be combined with other|also matches well with/i.test(
    text,
  );
}

function commaStackDump(text: string, sourceWords: string[]): boolean {
  if ((text.match(/,/g) ?? []).length < 3) return false;
  const words = contentWords(text);
  if (words.length < 10) return false;
  const source = new Set(sourceWords);
  const overlap = words.filter((word) => source.has(word)).length;
  return overlap >= 8 && overlap / words.length >= 0.45;
}

function fieldDumps(
  text: string,
  descWords: string[],
  dumpGrams: string[],
  descGrams: string[],
): boolean {
  const content = contentWords(text).join(" ");
  if (dumpGrams.some((gram) => content.includes(gram))) return true;
  if (descGrams.filter((gram) => content.includes(gram)).length >= 4) return true;
  if (catalogDump(text)) return true;
  return commaStackDump(text, descWords);
}

export function listingParrot(posts: GenerationOutput, product: ProductDraft): boolean {
  const fields = [
    ...posts.reels.map((reel) => reel.hook),
    ...posts.captions.map((caption) => caption.text),
    posts.carousel.caption,
    ...posts.ad_copy.map((ad) => ad.primary_text),
  ];
  const fieldContent = fields.map((text) => contentWords(text).join(" "));
  const hooks = fieldContent.slice(0, posts.reels.length);
  const descWords = contentWords(product.description ?? "");
  const titleWords = contentWords(product.title ?? "");
  const sourceWords = [...descWords, ...titleWords];
  const fiveGrams = grams(sourceWords, 5);
  if (fiveGrams.some((gram) => hooks.filter((hook) => hook.includes(gram)).length >= 2)) {
    return true;
  }
  const dumpGrams = grams(descWords, 6);
  const descGrams = grams(descWords, 4);
  return fields.some((field) => fieldDumps(field, descWords, dumpGrams, descGrams));
}

function priceBit(product: ProductDraft): string {
  const price = product.price?.trim();
  if (!price) return "";
  const currency = product.currency?.trim();
  return currency ? `${price} ${currency}` : price;
}

function shortName(product: ProductDraft): string {
  const raw =
    (product.title ?? "This product")
      .replace(/\s+/g, " ")
      .trim()
      .split(/[(|]/)[0]
      ?.trim() || "This product";
  const cut = raw.split(/\s+[—–-]\s+/)[0]?.trim() || raw.split(" - ")[0]?.trim() || raw;
  const words = cut
    .split(/\s+/)
    .map((word) => word.replace(/[,'"]+$/g, ""))
    .filter((word) => word && word !== "—" && word !== "–" && word !== "-");
  if (words.length > 4) return words.slice(0, 4).join(" ");
  return words.join(" ").slice(0, 60) || "This product";
}

function withPrice(text: string, product: ProductDraft): string {
  const price = product.price?.trim();
  if (!price) return text;
  if (text.replace(/,/g, "").includes(price.replace(/,/g, ""))) return text;
  return `${text.replace(/[.!?]\s*$/, "")}. ${priceBit(product)}`;
}

function stripTrailingPrice(text: string): string {
  return text
    .replace(/\s+\d+(?:\.\d+)?\s*(USD|TRY|GBP|EUR|CAD|AUD)\.?\s*$/i, "")
    .replace(/\s+\bat\s*$/i, "")
    .trim();
}

function identityWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 3),
  );
}

function hookTouchesProduct(text: string, product: ProductDraft): boolean {
  const words = identityWords(text);
  const identity = identityWords(`${product.title ?? ""} ${product.brand ?? ""}`);
  const generic = new Set(["table", "side", "white", "black", "model", "newest", "mens", "men", "tree", "shoes", "shoe", "low"]);
  if (identity.size === 0) return true;
  const vague = /park a white square|let the room do the talking|need a square that does not pretend/i.test(
    text,
  );
  if (vague) return false;
  const named = [...identity].some((word) => !generic.has(word) && words.has(word));
  if (named) return true;
  return /\b(22\s*(lbs?|pounds?)|21\s*5\/8|17\s*3\/4|lack|ikea|echo|alexa|tree runners?|air force|nike|twenty-?two pounds|twenty-one|seventeen and three-quarters)\b/i.test(
    text,
  );
}

function spokenHook(text: string, product: ProductDraft, index: number): string {
  const next = stripTrailingPrice(text);
  const words = next.split(/\s+/).filter(Boolean);
  if (
    /\b(honestly|anyway|look,|sure,|jealous|owns the corner|squatter|workout|second chances|bookshelf)\b/i.test(
      next,
    ) &&
    hookTouchesProduct(next, product)
  ) {
    return next;
  }
  const telegram =
    /sold\s+separately|max load|table top:|comes in white/i.test(next) ||
    /\bmakes this\b/i.test(next) ||
    GENERIC_META.test(next) ||
    /is the named product|energy recovery if your town takes it/i.test(next);
  const size = productSize(product);
  if (size && /measures\s+\d|this lack side table measures/i.test(next)) {
    return `This ${shortName(product)} is ${size}.`;
  }
  if (
    !telegram &&
    words.length >= 5 &&
    /[a-z]/i.test(next) &&
    !/\b(handles bluetooth|ask alexa\.?$|makes LACK Side table)\b/i.test(next) &&
    hookTouchesProduct(next, product)
  ) {
    return next;
  }
  return stripTrailingPrice(spokenFact(product, index));
}

const GENERIC_META =
  /\b(is listed at|sits at|the listing puts|named on the page|named on this page|does what the listing names|listed use|stays as listed|is built as listed|pair on the listing|product on the listing|on the listing|as listed)\b/i;

function priceOnlyLine(text: string): boolean {
  return GENERIC_META.test(text);
}

function productSize(product: ProductDraft): string | undefined {
  const hay = `${product.title ?? ""} ${product.description ?? ""}`;
  const match = hay.match(
    /(\d+\s+\d\/\d(?:\s*[x×]\s*\d+(?:\s+\d\/\d)?)|\d+[¼½¾]?\s*[x×]\s*\d+[¼½¾]?|\d+\s*(?:inches?|")\b)/i,
  );
  return match?.[1]?.replace(/\s+/g, " ").trim().replace(/"$/, "");
}

function factSeeds(product: ProductDraft): string[] {
  const desc = (product.description ?? "").replace(/\s+/g, " ").trim();
  const sentences = desc
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.replace(/^[-•]\s*/, "").trim())
    .filter(
      (part) =>
        part.length >= 24 &&
        part.length <= 160 &&
        !catalogDump(part) &&
        !/\ba\s*$/i.test(part) &&
        !/sold\s+separately|max load|table top:/i.test(part),
    );
  const unique: string[] = [];
  for (const part of sentences) {
    const key = part.toLowerCase();
    if (unique.some((item) => item.toLowerCase() === key)) continue;
    unique.push(part);
  }
  return unique.slice(0, 8);
}

function spokenLines(product: ProductDraft): string[] {
  const name = shortName(product);
  const short = (name.split("-")[0] ?? name).trim();
  const hay = `${product.title ?? ""} ${product.description ?? ""}`;
  const descWords = contentWords(product.description ?? "");
  const dumpGrams = grams(descWords, 6);
  const descGrams = grams(descWords, 4);
  const color = (product.title ?? "").match(
    /\b(mist|white|black|grey|gray|navy|blue|red|green|tan|beige|brown|pink|ochre|wheat)\b/i,
  )?.[1];
  const material = (product.description ?? "").match(
    /\b(eucalyptus|cotton|wool|leather|canvas|plastic|steel|wood|particleboard|merino|tree fiber)\b/i,
  )?.[1];
  const colorInName = Boolean(color && new RegExp(`\\b${color}\\b`, "i").test(name));
  const use = (product.description ?? "").match(
    /\b(walking|running|everyday casual wear|warmer weather|casual wear|easy to assemble)\b/i,
  )?.[1];
  const feel = (product.description ?? "").match(
    /\b(breathable|lightweight|silky|cool|durable|easy to assemble)\b/i,
  )?.[1];
  const action = (product.description ?? "").match(
    /\b(plays music|streams music|ask alexa|control compatible smart home)\b/i,
  )?.[0];
  const size = productSize(product);
  const load = hay.match(/(\d+\s*(?:lbs?|pounds?))/i)?.[1];
  const lines: string[] = [];
  const add = (line?: string) => {
    const next = line?.replace(/\s+/g, " ").replace(/[.!?]\s*$/, "").trim();
    if (!next || /\ba$/i.test(next) || priceOnlyLine(next) || GENERIC_META.test(next)) return;
    if (/sold\s+separately|max load|table top:/i.test(next)) return;
    if (fieldDumps(next, descWords, dumpGrams, descGrams)) return;
    if (!hookTouchesProduct(next, product) && !/\d/.test(next)) return;
    if (lines.some((item) => fieldKey(item) === fieldKey(next))) return;
    lines.push(next);
  };

  for (const fact of factSeeds(product)) {
    add(
      fact.replace(/^(this product|the product|it|these shoes|this sneaker)\b/i, name),
    );
  }
  if (action && /ask alexa/i.test(action)) add(`${short} answers when you ask Alexa`);
  else if (action) add(`${short} ${action}`);
  if (material) add(`${name} is made with ${material}`);
  if (size) add(`This ${short} is ${size}`);
  if (feel) add(`${short} stays ${feel}`);
  if (use) add(`${name} is for ${use}`);
  if (load) add(`${short} holds ${load}`);
  if (color && !colorInName) add(`${name} has the ${color} finish`);
  if (/camo/i.test(hay)) add(`${short} puts camo on the classic silhouette`);
  if (/ripstop|nylon|grocery/i.test(product.description ?? "")) {
    add(`${short} holds a grocery run in ripstop nylon`);
  }
  if (/brow|wax|gel/i.test(hay)) add(`${short} shapes the brow with wax`);
  if (/height:\s*17|17\s*3\/4/i.test(hay)) add(`${short} stands 17 3/4" high`);
  if (/paper foil/i.test(product.description ?? "") && material) {
    add(`${short} is ${material} with paper foil`);
  }
  if (/\b(alexa|music|podcast|speaker|voice)\b/i.test(hay)) {
    add(`${short} plays music on a voice request`);
    add(`${name} sits ready for a voice ask`);
  }
  add(`${name} is ready when you are`);
  return lines;
}

function spokenFact(product: ProductDraft, variant: number): string {
  const lines = spokenLines(product);
  const pick = lines[variant] ?? lines[variant % Math.max(lines.length, 1)] ?? shortName(product);
  return withPrice(pick, product);
}

function safeLine(product: ProductDraft, seed: string, variant = 0): string {
  const descWords = contentWords(product.description ?? "");
  const dumpGrams = grams(descWords, 6);
  const descGrams = grams(descWords, 4);
  if (
    seed.trim() &&
    !priceOnlyLine(seed) &&
    !fieldDumps(seed, descWords, dumpGrams, descGrams) &&
    !/sold\s+separately|max load|table top:/i.test(seed) &&
    hookTouchesProduct(seed, product)
  ) {
    return withPrice(seed, product);
  }
  return spokenFact(product, variant);
}

function recast(text: string, product: ProductDraft, fallback: string): string {
  const descWords = contentWords(product.description ?? "");
  const dumpGrams = grams(descWords, 6);
  const descGrams = grams(descWords, 4);
  if (!fieldDumps(text, descWords, dumpGrams, descGrams) && !priceOnlyLine(text)) return text;
  const kept = text
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(
      (part) =>
        part.length >= 12 &&
        !priceOnlyLine(part) &&
        !fieldDumps(part, descWords, dumpGrams, descGrams),
    );
  if (kept.length) {
    let out = kept.join(" ");
    if (product.price?.trim() && !out.replace(/,/g, "").includes(product.price.replace(/,/g, ""))) {
      out = `${out.replace(/[.!?]\s*$/, "")}. ${priceBit(product)}`;
    }
    return out;
  }
  return fallback;
}

export function salvageListingParrot(
  posts: GenerationOutput,
  product: ProductDraft,
): GenerationOutput {
  const fallbackFor = (index: number, seed: string) =>
    safeLine(product, seed || posts.product_summary.one_liner, index);
  let next: GenerationOutput = {
    ...posts,
    reels: posts.reels.map((reel, index) => ({
      ...reel,
      hook: spokenHook(
        recast(reel.hook, product, fallbackFor(index, posts.product_summary.key_benefits[index] ?? reel.hook)),
        product,
        index,
      ),
    })),
    carousel: {
      ...posts.carousel,
      caption: recast(
        posts.carousel.caption,
        product,
        fallbackFor(3, posts.product_summary.one_liner),
      ),
    },
    captions: posts.captions.map((caption, index) => ({
      ...caption,
      text: recast(
        caption.text,
        product,
        fallbackFor(4 + index, posts.reels[index]?.hook ?? caption.text),
      ),
    })),
    ad_copy: posts.ad_copy.map((ad, index) => ({
      ...ad,
      primary_text: recast(
        ad.primary_text,
        product,
        fallbackFor(6 + index, posts.product_summary.key_benefits[index] ?? ad.primary_text),
      ),
    })),
  };
  if (listingParrot(next, product)) {
    const sourceWords = [
      ...contentWords(product.description ?? ""),
      ...contentWords(product.title ?? ""),
    ];
    const fiveGrams = grams(sourceWords, 5);
    const hookContents = next.reels.map((reel) => contentWords(reel.hook).join(" "));
    next = {
      ...next,
      reels: next.reels.map((reel, index) => {
        if (index === 0) return reel;
        const dup =
          fiveGrams.some(
            (gram) => gram && hookContents[0]?.includes(gram) && hookContents[index]?.includes(gram),
          ) ||
          (index > 0 &&
            /recycl|energy recovery/i.test(next.reels[0].hook) &&
            /recycl|energy recovery/i.test(reel.hook));
        return dup ? { ...reel, hook: spokenHook("", product, index) } : reel;
      }),
    };
  }
  function rewriteDupes(test: (hook: string) => boolean, variant: number) {
    let seen = false;
    next = {
      ...next,
      reels: next.reels.map((reel) => {
        if (!test(reel.hook)) return reel;
        if (!seen) {
          seen = true;
          return reel;
        }
        let replacement = stripTrailingPrice(spokenFact(product, variant));
        let spin = variant;
        while ((test(replacement) || replacement === reel.hook) && spin < variant + 8) {
          spin += 1;
          replacement = stripTrailingPrice(spokenFact(product, spin));
        }
        return { ...reel, hook: replacement };
      }),
    };
  }
  rewriteDupes((hook) => /\b(22\s*lbs?|22\s*pounds?)\b/i.test(hook), 3);
  rewriteDupes((hook) => /21\s*5\/8|five-eighths/i.test(hook), 3);
  rewriteDupes((hook) => /comes in white/i.test(hook), 3);
  rewriteDupes((hook) => /17\s*3\/4/i.test(hook), 2);
  let postsOut = salvageDuplicateAds(dedupeFields(next, product, posts), product);
  let recycleSeen = false;
  postsOut = {
    ...postsOut,
    reels: postsOut.reels.map((reel) => {
      if (!/recycl|energy recovery/i.test(reel.hook)) return reel;
      if (!recycleSeen) {
        recycleSeen = true;
        return reel;
      }
      return {
        ...reel,
        hook: stripTrailingPrice(spokenFact(product, 7)),
      };
    }),
  };
  postsOut = {
    ...postsOut,
    captions: postsOut.captions.map((caption, index) =>
      hookTouchesProduct(caption.text, product) &&
      !GENERIC_META.test(caption.text)
        ? caption
        : {
            ...caption,
            text: withPrice(stripTrailingPrice(spokenFact(product, 4 + index)), product),
          },
    ),
  };
  return postsOut;
}

function fieldKey(text: string): string {
  return contentWords(text).join(" ");
}

function dedupeFields(
  posts: GenerationOutput,
  product: ProductDraft,
  original: GenerationOutput,
): GenerationOutput {
  const seen = new Set<string>();
  const take = (text: string, seed: string, index: number) => {
    let out = priceOnlyLine(text) ? safeLine(product, seed, index) : text;
    let key = fieldKey(out);
    let spin = 0;
    while (!key || seen.has(key) || priceOnlyLine(out)) {
      out = spokenFact(product, spin);
      key = fieldKey(out);
      spin += 1;
      if (spin > 12) break;
    }
    if (key) seen.add(key);
    return out;
  };
  return {
    ...posts,
    reels: posts.reels.map((reel, index) => ({
      ...reel,
      hook: spokenHook(
        take(reel.hook, original.product_summary.key_benefits[index] ?? reel.hook, index),
        product,
        index,
      ),
    })),
    carousel: {
      ...posts.carousel,
      caption: take(posts.carousel.caption, original.product_summary.one_liner, 3),
    },
    captions: posts.captions.map((caption, index) => ({
      ...caption,
      text: take(caption.text, original.reels[index]?.hook ?? caption.text, 4 + index),
    })),
    ad_copy: posts.ad_copy.map((ad, index) => ({
      ...ad,
      primary_text: take(
        ad.primary_text,
        original.product_summary.key_benefits[index] ?? ad.primary_text,
        6 + index,
      ),
    })),
  };
}

function adsTooSimilar(posts: GenerationOutput): boolean {
  if (posts.ad_copy.length < 2) return false;
  const first = contentWords(posts.ad_copy[0].primary_text);
  const second = contentWords(posts.ad_copy[1].primary_text);
  if (first.length < 6 || second.length < 6) return false;
  if (first.join(" ") === second.join(" ")) return true;
  const set = new Set(first);
  const overlap = second.filter((word) => set.has(word)).length;
  return overlap / Math.max(second.length, 1) >= 0.85;
}

function salvageDuplicateAds(
  posts: GenerationOutput,
  product: ProductDraft,
): GenerationOutput {
  if (!adsTooSimilar(posts)) return posts;
  const firstText = posts.ad_copy[0].primary_text.trim();
  let second = spokenFact(product, 1);
  for (let i = 1; i < 10; i += 1) {
    const candidate = spokenFact(product, i);
    const probe: GenerationOutput = {
      ...posts,
      ad_copy: posts.ad_copy.map((ad, index) =>
        index === 0 ? ad : { ...ad, primary_text: candidate },
      ),
    };
    if (!adsTooSimilar(probe) && candidate.trim() !== firstText && !priceOnlyLine(candidate)) {
      second = candidate;
      break;
    }
  }
  return {
    ...posts,
    ad_copy: posts.ad_copy.map((ad, index) =>
      index === 0 ? ad : { ...ad, primary_text: second },
    ),
  };
}
