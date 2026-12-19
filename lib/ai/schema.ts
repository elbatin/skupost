import { z } from "zod";

export const stageASchema = z.object({
  audience: z.string().min(1),
  angles: z.array(z.string().min(1)).length(3),
  objections: z.array(z.string().min(1)).length(3),
});

export const productSummarySchema = z.object({
  one_liner: z.string().min(1),
  audience: z.string().min(1),
  key_benefits: z.array(z.string().min(1)).length(3),
});

export const reelSchema = z.object({
  hook: z.string().min(1),
  script: z.string().min(1),
  on_screen_text: z.array(z.string().min(1)).min(1),
  cta: z.string().min(1),
});

export const carouselSchema = z.object({
  slides: z
    .array(z.object({ headline: z.string().min(1), body: z.string().min(1) }))
    .min(5)
    .max(7),
  caption: z.string().min(1),
});

export const storySchema = z.object({ idea: z.string().min(1), text: z.string().min(1) });

export const captionSchema = z.object({
  platform: z.enum(["instagram", "tiktok"]),
  text: z.string().min(1),
  hashtags: z.array(z.string().min(1)).min(3).max(8),
});

export const adCopySchema = z.object({
  angle: z.string().min(1),
  primary_text: z.string().min(1),
  headline: z.string().min(1),
});

export const reelsSliceSchema = z.object({ reels: z.array(reelSchema).length(3) });
export const carouselSliceSchema = z.object({ carousel: carouselSchema });
export const storiesSliceSchema = z.object({ stories: z.array(storySchema).length(5) });
export const captionsSliceSchema = z.object({ captions: z.array(captionSchema).length(2) });
export const adsSliceSchema = z.object({ ad_copy: z.array(adCopySchema).length(2) });

export const generationOutputSchema = z.object({
  product_summary: productSummarySchema,
  reels: reelsSliceSchema.shape.reels,
  carousel: carouselSchema,
  stories: storiesSliceSchema.shape.stories,
  captions: captionsSliceSchema.shape.captions,
  ad_copy: adsSliceSchema.shape.ad_copy,
});

export type StageAResult = z.infer<typeof stageASchema>;
export type GenerationOutput = z.infer<typeof generationOutputSchema>;
export type ProductSummary = z.infer<typeof productSummarySchema>;

export type PartialGeneration = {
  product_summary: ProductSummary;
  reels: GenerationOutput["reels"];
  carousel: GenerationOutput["carousel"] | null;
  stories: GenerationOutput["stories"];
  captions: GenerationOutput["captions"];
  ad_copy: GenerationOutput["ad_copy"];
};

export const STAGE_B_SLICES = ["reels", "stories", "carousel", "captions", "ads"] as const;
export type StageBSlice = (typeof STAGE_B_SLICES)[number];
