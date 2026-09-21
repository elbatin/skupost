import { CopyButton } from "@/components/ui/CopyButton";
import { LabelCard } from "@/components/ui/LabelCard";
import type { GenerationOutput } from "@/lib/ai/schema";

export function GenerationCards({
  posts,
  skipFirstReel = false,
  showCopy = true,
}: {
  posts: GenerationOutput;
  skipFirstReel?: boolean;
  showCopy?: boolean;
}) {
  const reels = skipFirstReel ? posts.reels.slice(1) : posts.reels;
  const reelOffset = skipFirstReel ? 1 : 0;
  return (
    <div className="flex flex-col gap-space-5">
      {reels.map((reel, index) => (
        <LabelCard key={`reel-${index + reelOffset}`} sku={`REEL ${index + reelOffset + 1}`}>
          <p>{reel.hook}</p>
          <p className="mt-space-2">{reel.script}</p>
          {showCopy ? (
            <CopyButton
              text={[reel.hook, reel.script, reel.cta].join("\n")}
              idleLabel="Copy for Reels"
            />
          ) : null}
        </LabelCard>
      ))}
      <LabelCard sku="CAROUSEL">
        {posts.carousel.slides.map((slide, slideIndex) => (
          <p key={slide.headline} className={slideIndex === 0 ? undefined : "mt-space-2"}>
            {slide.headline}: {slide.body}
          </p>
        ))}
        {showCopy ? <CopyButton text={posts.carousel.caption} idleLabel="Copy Instagram caption" /> : null}
      </LabelCard>
      {posts.stories.map((story, index) => (
        <LabelCard key={`story-${index}`} sku={`STORY ${index + 1}`}>
          <p>{story.idea}</p>
          <p className="mt-space-2">{story.text}</p>
          {showCopy ? (
            <CopyButton text={`${story.idea}\n${story.text}`} idleLabel="Copy for Stories" />
          ) : null}
        </LabelCard>
      ))}
      {posts.captions.map((caption) => (
        <LabelCard key={caption.platform} sku={caption.platform.toUpperCase()}>
          <p>{caption.text}</p>
          {showCopy ? (
            <CopyButton
              text={caption.text}
              idleLabel={caption.platform === "instagram" ? "Copy for Instagram" : "Copy for TikTok"}
            />
          ) : null}
        </LabelCard>
      ))}
      {posts.ad_copy.map((ad, index) => (
        <LabelCard key={`ad-${index}`} sku={`AD ${index + 1}`}>
          <p>{ad.headline}</p>
          <p className="mt-space-2">{ad.primary_text}</p>
          {showCopy ? (
            <CopyButton text={`${ad.headline}\n${ad.primary_text}`} idleLabel="Copy ad text" />
          ) : null}
        </LabelCard>
      ))}
    </div>
  );
}
