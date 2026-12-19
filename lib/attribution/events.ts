export const FUNNEL_EVENTS = [
  "landing_view",
  "sample_demo_click",
  "demo_start",
  "demo_success",
  "demo_fail",
  "demo_abandon",
  "signup_view",
  "signup_done",
  "checkout_start",
] as const;

export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

export function isFunnelEvent(value: unknown): value is FunnelEvent {
  return typeof value === "string" && (FUNNEL_EVENTS as readonly string[]).includes(value);
}
