import { GenerationCards } from "@/lib/generation-cards";
import { SHOWCASE_POSTS, SHOWCASE_PRODUCT } from "@/lib/showcase/sample";

export function ShowcasePreview() {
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
          Example week. Your run uses the listing you paste — Amazon, Shopify, IKEA, Allbirds, and other open product pages.
        </p>
      </div>
      <div className="flex flex-col gap-space-5 text-left">
        <GenerationCards posts={SHOWCASE_POSTS} showCopy={false} />
      </div>
    </section>
  );
}
