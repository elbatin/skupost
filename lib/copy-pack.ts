import type { GenerationOutput } from "@/lib/ai/schema";

export function copyAllReels(posts: GenerationOutput): string {
  return posts.reels
    .map(
      (reel, index) =>
        `REEL ${index + 1}\n${reel.hook}\n${reel.script}\n${reel.cta}`,
    )
    .join("\n\n");
}

export function copyAllStories(posts: GenerationOutput): string {
  return posts.stories
    .map((story, index) => `STORY ${index + 1}\n${story.idea}\n${story.text}`)
    .join("\n\n");
}

export function copyAllCaptions(posts: GenerationOutput): string {
  return posts.captions
    .map((caption) => `${caption.platform.toUpperCase()}\n${caption.text}\n${caption.hashtags.join(" ")}`)
    .join("\n\n");
}

export function copyAllAds(posts: GenerationOutput): string {
  return posts.ad_copy
    .map((ad, index) => `AD ${index + 1}\n${ad.headline}\n${ad.primary_text}`)
    .join("\n\n");
}

export function copyCarousel(posts: GenerationOutput): string {
  const slides = posts.carousel.slides
    .map((slide, index) => `${index + 1}. ${slide.headline}: ${slide.body}`)
    .join("\n");
  return `CAROUSEL\n${slides}\n${posts.carousel.caption}`;
}

export function plainTextPack(posts: GenerationOutput): string {
  return [
    copyAllReels(posts),
    copyCarousel(posts),
    copyAllStories(posts),
    copyAllCaptions(posts),
    copyAllAds(posts),
  ].join("\n\n");
}
