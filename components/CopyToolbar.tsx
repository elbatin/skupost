"use client";

import { CopyButton } from "@/components/ui/CopyButton";
import type { GenerationOutput } from "@/lib/ai/schema";
import {
  copyAllAds,
  copyAllCaptions,
  copyAllReels,
  copyAllStories,
  plainTextPack,
} from "@/lib/copy-pack";

export function CopyToolbar({ posts }: { posts: GenerationOutput }) {
  return (
    <div className="flex flex-wrap gap-space-3">
      <CopyButton text={plainTextPack(posts)} idleLabel="Copy all as text" />
      <CopyButton text={copyAllReels(posts)} idleLabel="Copy all Reels" />
      <CopyButton text={copyAllStories(posts)} idleLabel="Copy all Stories" />
      <CopyButton text={copyAllCaptions(posts)} idleLabel="Copy all Captions" />
      <CopyButton text={copyAllAds(posts)} idleLabel="Copy all Ads" />
    </div>
  );
}
