import Link from "next/link";
import { getUsageSummary } from "@/lib/billing/entitlement";

export async function UsageLine() {
  const usage = await getUsageSummary();
  if (!usage) return null;

  const nearLimit = usage.remaining <= 3;
  const className = nearLimit
    ? "max-w-measure text-small font-semibold text-ink/70"
    : "max-w-measure text-small text-ink/70";

  if (usage.kind === "free" || usage.kind === "inactive") {
    return (
      <p className={className}>
        Free plan — {usage.used} of {usage.cap} used.{" "}
        <Link href="/pricing" className="underline">
          See pricing
        </Link>{" "}
        to subscribe.
      </p>
    );
  }

  return (
    <p className={className}>
      {usage.used} / {usage.cap} generations used this period.
    </p>
  );
}
