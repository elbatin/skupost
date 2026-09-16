import { CopyButton } from "@/components/ui/CopyButton";
import { LabelCard } from "@/components/ui/LabelCard";
import type { GenerationOutput } from "@/lib/ai/schema";

const WEEK_PLAN = [
  "Day 1 — post this Reel",
  "Day 2 — post this Reel",
  "Day 3 — post this Reel",
] as const;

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
      {reels.map((reel, index) => {
        const day = WEEK_PLAN[index + reelOffset];
        return (
          <LabelCard key={`reel-${index + reelOffset}`} sku={`REEL ${index + reelOffset + 1}`}>
            {day ? <p className="text-small">{day}</p> : null}
            <p className={day ? "mt-space-2" : undefined}>{reel.hook}</p>
            <p className="mt-space-2">{reel.script}</p>
            {showCopy ? (
              <CopyButton
                text={[reel.hook, reel.script, reel.cta].join("\n")}
                idleLabel="Copy for Reels"
              />
            ) : null}
          </LabelCard>
        );
      })}
      <LabelCard sku="CAROUSEL">
        <p className="text-small">Day 4 — carousel</p>
        {posts.carousel.slides.map((slide) => (
          <p key={slide.headline} className="mt-space-2">
            {slide.headline}: {slide.body}
          </p>
        ))}
        {showCopy ? <CopyButton text={posts.carousel.caption} idleLabel="Copy Instagram caption" /> : null}
      </LabelCard>
      {posts.stories.map((story, index) => (
        <LabelCard key={`story-${index}`} sku={`STORY ${index + 1}`}>
          {index === 0 ? <p className="text-small">Days 5–7 — Stories</p> : null}
          <p className={index === 0 ? "mt-space-2" : undefined}>{story.idea}</p>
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
