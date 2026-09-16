import Link from "next/link";
import type { LimitUpgrade } from "@/lib/billing/limits";

export function LimitUpgradeAction({ upgrade }: { upgrade: LimitUpgrade }) {
  return (
    <Link
      href={upgrade.href}
      className="inline-flex w-fit shrink-0 items-center justify-center rounded-md bg-signal px-space-4 py-space-2 text-body font-semibold text-paper"
    >
      {upgrade.label}
    </Link>
  );
}
