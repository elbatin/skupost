"use client";

import { CopyToolbar } from "@/components/CopyToolbar";
import type { GenerationOutput } from "@/lib/ai/schema";

export function PublicCopy({ posts }: { posts: GenerationOutput }) {
  return <CopyToolbar posts={posts} />;
}
