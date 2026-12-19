import type { GenerationOutput } from "@/lib/ai/schema";

export const SHOWCASE_PRODUCT = "Mill Hollow canvas tote";

export const SHOWCASE_POSTS: GenerationOutput = {
  product_summary: {
    one_liner: "A heavy canvas tote that lasts longer than the weekend trip.",
    audience: "Shoppers who want one bag for market, gym, and travel.",
    key_benefits: ["Holds a week of groceries", "Sits upright", "Washes without sag"],
  },
  reels: [
    {
      hook: "Your tote already did the hard part.",
      script:
        "Open on the weight. Then the weekend. Then the wash. This is the bag that still stands up Monday.",
      on_screen_text: ["Holds the week", "Stands up wet"],
      cta: "Shop the tote.",
    },
    {
      hook: "If it slumps, it is not a tote.",
      script: "Show the empty bag sitting open. Then fill it. Then pick it up with one hand.",
      on_screen_text: ["Sits upright", "One-hand lift"],
      cta: "Get the canvas tote.",
    },
    {
      hook: "Stop buying a new bag every season.",
      script: "Cut from last year’s pile to this year’s one tote. Same straps. Same canvas.",
      on_screen_text: ["One tote", "Every season"],
      cta: "Keep this one.",
    },
  ],
  carousel: {
    slides: [
      { headline: "Load it", body: "Groceries, laptop, and a jacket in one trip." },
      { headline: "Stand it", body: "The base stays flat when you set it down." },
      { headline: "Wash it", body: "Canvas that does not go limp after a cycle." },
      { headline: "Carry it", body: "Straps that sit on the shoulder, not the neck." },
      { headline: "Keep it", body: "One bag instead of three cheap ones." },
    ],
    caption: "The tote that still looks like a tote after the wash.",
  },
  stories: [
    { idea: "Weight check", text: "Drop a full tote on a counter. It does not fold." },
    { idea: "Market run", text: "Six bags of produce. One tote. Hands free." },
    { idea: "Wash day", text: "In the machine. Out standing." },
    { idea: "Travel", text: "Under the seat. Still opens at the hotel." },
    { idea: "Gift", text: "Give the bag people actually reuse." },
  ],
  captions: [
    {
      platform: "instagram",
      text: "A tote that holds the week and still sits upright. Canvas, not costume.",
      hashtags: ["#tote", "#canvas", "#everydaycarry", "#millhollow"],
    },
    {
      platform: "tiktok",
      text: "If your bag slumps when you set it down, it is not this one.",
      hashtags: ["#tote", "#packwithme", "#canvasbag", "#millhollow"],
    },
  ],
  ad_copy: [
    {
      angle: "Durability",
      primary_text: "Buy one canvas tote. Stop replacing it every season.",
      headline: "The tote that lasts the week.",
    },
    {
      angle: "Form",
      primary_text: "It sits upright empty. It still sits upright full.",
      headline: "A tote that stands.",
    },
  ],
};
