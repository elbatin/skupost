import { validateHashtagPack, IG_PRICE_LINE } from "../lib/channels/hashtag-pack.ts";

const price = IG_PRICE_LINE;
let failed = 0;

function check(name, input, expectPass) {
  const problem = validateHashtagPack(input);
  const passed = problem === null;
  if (passed !== expectPass) {
    failed += 1;
    console.error("FAIL", name, problem);
  } else {
    console.log("ok", name);
  }
}

const good = {
  comments: [
    "The [detail] on this [product] really comes through in the close-up.",
    "That [detail] makes the [product] read clearly at thumbnail size.",
    "The way the [detail] sits on the [product] is the part I'd lead with.",
  ],
  dm: `One product link becomes a full week of posts: 3 Reels scripts, 1 carousel, 5 Stories, 2 captions, 2 ads. ${price}.`,
  reelIdea: "Show one product link turning into a week of posts.",
  reelCaption: `One product link, a full week of posts: 3 Reels scripts, 1 carousel, 5 Stories, 2 captions, 2 ads. ${price}.`,
};

check("valid pack", good, true);
check(
  "invented product",
  { ...good, comments: ["The grain on this wooden cutting board is the shot.", ...good.comments.slice(1)] },
  false,
);
check(
  "missing placeholders",
  { ...good, comments: ["Nice photo.", ...good.comments.slice(1)] },
  false,
);
check(
  "price without dollar",
  { ...good, dm: "Starter is 29 a month.", reelCaption: "One link." },
  false,
);
check(
  "founder line in a comment",
  {
    ...good,
    comments: ["I'm building a tool, and the [detail] on this [product] is the part I'd ask about.", ...good.comments.slice(1)],
  },
  false,
);
check(
  "caption says it writes captions",
  { ...good, reelCaption: `Skupost writes captions from one link. ${price}.` },
  false,
);
check(
  "price missing launch offer",
  { ...good, dm: "Starter is $29/month.", reelCaption: "One link, $29/month." },
  false,
);

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("hashtag pack validator ok");
