function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim().replace(/^['"]|['"]$/g, "").trim();
  return trimmed ? trimmed : undefined;
}

export type PolarMode = "sandbox" | "production";

export function polarMode(): PolarMode {
  const raw = process.env.POLAR_ENV?.trim().replace(/^['"]|['"]$/g, "").toLowerCase();
  return raw === "production" ? "production" : "sandbox";
}

export const polarEnv = {
  get mode(): PolarMode {
    return polarMode();
  },
  get productionAccessToken(): string | undefined {
    return optional(process.env.POLAR_ACCESS_TOKEN);
  },
  get sandboxAccessToken(): string | undefined {
    return optional(process.env.POLAR_SANDBOX_ACCESS_TOKEN);
  },
  get accessToken(): string | undefined {
    return polarMode() === "production"
      ? polarEnv.productionAccessToken
      : polarEnv.sandboxAccessToken;
  },
  get webhookSecret(): string | undefined {
    // Dashboard-only Polar webhook secret. Do not invent one; verifyEvent already uses this.
    return polarMode() === "production"
      ? optional(process.env.POLAR_WEBHOOK_SECRET)
      : optional(process.env.POLAR_SANDBOX_WEBHOOK_SECRET);
  },
  get productIdStarter(): string | undefined {
    return polarMode() === "production"
      ? optional(process.env.POLAR_PRODUCT_ID_STARTER)
      : optional(process.env.POLAR_SANDBOX_PRODUCT_ID_STARTER);
  },
  get productIdPro(): string | undefined {
    return polarMode() === "production"
      ? optional(process.env.POLAR_PRODUCT_ID_PRO)
      : optional(process.env.POLAR_SANDBOX_PRODUCT_ID_PRO);
  },
};

export function productIdForPlan(plan: "starter" | "pro"): string | undefined {
  return plan === "starter" ? polarEnv.productIdStarter : polarEnv.productIdPro;
}

export function planForProductId(productId: string | undefined): "starter" | "pro" | null {
  if (!productId) return null;
  if (productId === polarEnv.productIdStarter) return "starter";
  if (productId === polarEnv.productIdPro) return "pro";
  return null;
}
