import type { LimitKind } from "@/lib/ai/types";

export type LimitUpgrade = {
  href: string;
  label: string;
};

export const LIMIT_UPGRADE: Record<LimitKind, LimitUpgrade | null> = {
  free: { href: "/pricing?plan=starter", label: "Upgrade to Starter" },
  starter: { href: "/pricing?plan=pro", label: "Upgrade to Pro" },
  inactive: { href: "/pricing", label: "See pricing" },
  pro: null,
};

export function parseLimitKind(value: unknown): LimitKind | null {
  if (value === "free" || value === "starter" || value === "pro" || value === "inactive") {
    return value;
  }
  return null;
}
