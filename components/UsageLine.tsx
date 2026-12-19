import { LimitUpgradeAction } from "@/components/LimitUpgradeAction";
import { getUsageSummary } from "@/lib/billing/entitlement";
import { LIMIT_UPGRADE } from "@/lib/billing/limits";

export async function UsageLine() {
  const usage = await getUsageSummary();
  if (!usage) return null;

  const nearLimit = usage.remaining <= 3;
  const atLimit = usage.remaining === 0;
  const className = nearLimit
    ? "max-w-measure text-small font-semibold text-ink/70"
    : "max-w-measure text-small text-ink/70";
  const upgrade = LIMIT_UPGRADE[usage.kind];

  if (usage.kind === "free" || usage.kind === "inactive") {
    return (
      <div className="flex flex-col items-start gap-space-3">
        <p className={className}>
          {usage.kind === "inactive" ? "Plan inactive" : "Free plan"} — {usage.used} of {usage.cap}{" "}
          used.
        </p>
        {atLimit && upgrade ? <LimitUpgradeAction upgrade={upgrade} /> : null}
      </div>
    );
  }

  if (usage.kind === "pro" && atLimit) {
    return (
      <p className={className}>
        {usage.used} / {usage.cap} generations used this period. Wait until the next period, or email
        hello@skupost.com.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-space-3">
      <p className={className}>
        {usage.used} / {usage.cap} generations used this period.
      </p>
      {atLimit && upgrade ? <LimitUpgradeAction upgrade={upgrade} /> : null}
    </div>
  );
}
