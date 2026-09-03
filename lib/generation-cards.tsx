import { CopyButton } from "@/components/ui/CopyButton";
import { LabelCard } from "@/components/ui/LabelCard";
import type { GenerationOutput } from "@/lib/ai/schema";

export function GenerationCards({
  posts,
  skipFirstReel = false,
}: {
  posts: GenerationOutput;
  skipFirstReel?: boolean;
}) {
  const reels = skipFirstReel ? posts.reels.slice(1) : posts.reels;
  const reelOffset = skipFirstReel ? 1 : 0;
  return (
    <div className="flex flex-col gap-space-4">
      {reels.map((reel, index) => (
        <LabelCard key={`reel-${index + reelOffset}`} sku={`REEL ${index + reelOffset + 1}`}>
          <p>{reel.hook}</p>
          <p className="mt-space-2">{reel.script}</p>
          <CopyButton text={[reel.hook, reel.script, reel.cta].join("\n")} />
        </LabelCard>
      ))}
      <LabelCard sku="CAROUSEL">
        {posts.carousel.slides.map((slide) => (
          <p key={slide.headline} className="mt-space-2">
            {slide.headline}: {slide.body}
          </p>
        ))}
        <CopyButton text={posts.carousel.caption} />
      </LabelCard>
      {posts.stories.map((story, index) => (
        <LabelCard key={`story-${index}`} sku={`STORY ${index + 1}`}>
          <p>{story.idea}</p>
          <p className="mt-space-2">{story.text}</p>
          <CopyButton text={`${story.idea}\n${story.text}`} />
        </LabelCard>
      ))}
      {posts.captions.map((caption) => (
        <LabelCard key={caption.platform} sku={caption.platform.toUpperCase()}>
          <p>{caption.text}</p>
          <CopyButton text={caption.text} />
        </LabelCard>
      ))}
      {posts.ad_copy.map((ad, index) => (
        <LabelCard key={`ad-${index}`} sku={`AD ${index + 1}`}>
          <p>{ad.headline}</p>
          <p className="mt-space-2">{ad.primary_text}</p>
          <CopyButton text={`${ad.headline}\n${ad.primary_text}`} />
        </LabelCard>
      ))}
    </div>
  );
}
