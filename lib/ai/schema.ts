import { z } from "zod";

export const stageASchema = z.object({
  audience: z.string().min(1),
  angles: z.array(z.string().min(1)).length(3),
  objections: z.array(z.string().min(1)).length(3),
});

export const generationOutputSchema = z.object({
  product_summary: z.object({
    one_liner: z.string().min(1),
    audience: z.string().min(1),
    key_benefits: z.array(z.string().min(1)).length(3),
  }),
  reels: z
    .array(
      z.object({
        hook: z.string().min(1),
        script: z.string().min(1),
        on_screen_text: z.array(z.string().min(1)).min(1),
        cta: z.string().min(1),
      }),
    )
    .length(3),
  carousel: z.object({
    slides: z
      .array(z.object({ headline: z.string().min(1), body: z.string().min(1) }))
      .min(5)
      .max(7),
    caption: z.string().min(1),
  }),
  stories: z
    .array(z.object({ idea: z.string().min(1), text: z.string().min(1) }))
    .length(5),
  captions: z
    .array(
      z.object({
        platform: z.enum(["instagram", "tiktok"]),
        text: z.string().min(1),
        hashtags: z.array(z.string().min(1)).min(3).max(8),
      }),
    )
    .length(2),
  ad_copy: z
    .array(
      z.object({
        angle: z.string().min(1),
        primary_text: z.string().min(1),
        headline: z.string().min(1),
      }),
    )
    .length(2),
});

export type StageAResult = z.infer<typeof stageASchema>;
export type GenerationOutput = z.infer<typeof generationOutputSchema>;
