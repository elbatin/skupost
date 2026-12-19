export const IG_PRICE_LINE = "$29/month (first month $23.20 with LAUNCH20)";

const PRODUCT_NAMES =
  /\b(cutting boards?|candles?|tote bags?|jewelry|jewellery|necklaces?|earrings?|rings?|mugs?|soaps?|skincare|clothing|dresses?|shirts?|hoodies?|shoes?|sneakers?|prints?|stickers?|planners?|notebooks?|ceramics?|pottery|knitwear|sweaters?|bags?)\b/i;

const WEEK_OF_POSTS = /3 reels scripts?.{0,40}1 carousel.{0,40}5 stories.{0,40}2 captions?.{0,40}2 ads/i;
const WRITES_CAPTIONS = /writes? (?:social media )?captions?/i;
const FOUNDER_IN_COMMENT = /i'm building|i am building|skupost/i;

export function validateHashtagPack(input: {
  comments: string[];
  dm: string;
  reelIdea: string;
  reelCaption: string;
}): string | null {
  if (input.comments.length < 3) return "Need three comments.";
  for (const comment of input.comments) {
    if (!/\[product\]/i.test(comment) || !/\[detail\]/i.test(comment)) {
      return "Each comment needs [product] and [detail].";
    }
    if (PRODUCT_NAMES.test(comment)) return "A comment names a specific product.";
    if (FOUNDER_IN_COMMENT.test(comment)) return "A comment mentions the founder or Skupost.";
  }
  const offer = `${input.dm} ${input.reelCaption}`;
  if (!WEEK_OF_POSTS.test(offer)) {
    return "The DM or caption does not describe the week of posts.";
  }
  if (WRITES_CAPTIONS.test(offer)) return "The DM or caption says it writes captions.";
  if (!input.dm.includes(IG_PRICE_LINE) || !input.reelCaption.includes(IG_PRICE_LINE)) {
    return "The DM and caption need the exact price, dollar signs included.";
  }
  return null;
}
