import { LabelCard } from "@/components/ui/LabelCard";
import { GenerationCards } from "@/lib/generation-cards";
import { SHOWCASE_POSTS, SHOWCASE_PRODUCT } from "@/lib/showcase/sample";

export function ShowcasePreview() {
  const first = SHOWCASE_POSTS.reels[0];
  const second = SHOWCASE_POSTS.reels[1];
  const rest: typeof SHOWCASE_POSTS = {
    ...SHOWCASE_POSTS,
    reels: SHOWCASE_POSTS.reels.slice(2),
  };

  return (
    <section
      aria-labelledby="showcase-heading"
      className="flex w-full flex-col gap-space-5 [animation:home-reveal_240ms_ease-out]"
    >
      <div>
        <h2 id="showcase-heading" className="font-heading text-h2 font-semibold">
          {SHOWCASE_PRODUCT}
        </h2>
        <p className="mt-space-2 text-small">
          Example week. Your run uses the listing you paste — Amazon, Shopify, Walmart, and other public product pages.
        </p>
      </div>
      <div className="flex flex-col gap-space-5 text-left">
        <LabelCard sku="REEL 1">
          <p>{first.hook}</p>
          <p className="mt-space-2">{first.script}</p>
        </LabelCard>
        <LabelCard sku="REEL 2">
          <p>{second.hook}</p>
          <p className="mt-space-2">{second.script}</p>
        </LabelCard>
        <div className="pointer-events-none max-h-96 select-none overflow-hidden blur-[3px] opacity-80">
          <GenerationCards posts={rest} showCopy={false} />
        </div>
      </div>
    </section>
  );
}
