"use client";

import type { FunnelEvent } from "@/lib/attribution/events";
import { heldUtm, rememberUtm } from "@/lib/attribution/touch";

if (typeof window !== "undefined") rememberUtm(window.location.search);

export function trackFunnel(event: FunnelEvent, errorCode?: string) {
  const held = heldUtm();
  const body = JSON.stringify({
    event,
    error_code: errorCode ?? "",
    utm_source: held?.source ?? "",
    utm_campaign: held?.campaign ?? "",
  });
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/events", blob)) return;
    }
  } catch {
    /* fall through to fetch */
  }
  void fetch("/api/events", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}
