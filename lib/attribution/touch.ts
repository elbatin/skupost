export const ACQUISITION_COOKIE = "sk_acq";
export const ACQUISITION_MAX_AGE = 60 * 60 * 24 * 30;

const UTM_MAX = 120;
const REFERRER_MAX = 300;

export type AcquisitionTouch = {
  source: string;
  campaign: string;
  referrer: string;
};

export function sanitizeAttribution(value: string | null | undefined, max: number): string {
  if (!value) return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

function hostKey(host: string): string {
  const bare = host.toLowerCase().replace(/:\d+$/, "").replace(/^www\./, "");
  if (bare === "127.0.0.1" || bare === "::1" || bare === "[::1]") return "localhost";
  return bare;
}

export function externalReferrer(referer: string | null, requestHost: string): string {
  if (!referer) return "";
  try {
    const url = new URL(referer);
    if (hostKey(url.host) === hostKey(requestHost)) return "";
    return sanitizeAttribution(`${url.origin}${url.pathname}`, REFERRER_MAX);
  } catch {
    return "";
  }
}

export function touchFromLanding(
  searchParams: { get(name: string): string | null },
  requestHost: string,
  referer: string | null,
): AcquisitionTouch {
  return {
    source: sanitizeAttribution(searchParams.get("utm_source"), UTM_MAX),
    campaign: sanitizeAttribution(searchParams.get("utm_campaign"), UTM_MAX),
    referrer: externalReferrer(referer, requestHost),
  };
}

export function serializeTouch(touch: AcquisitionTouch): string {
  return JSON.stringify({
    source: sanitizeAttribution(touch.source, UTM_MAX),
    campaign: sanitizeAttribution(touch.campaign, UTM_MAX),
    referrer: sanitizeAttribution(touch.referrer, REFERRER_MAX),
  });
}

const UTM_HOLD_KEY = "sk_utm";

export function rememberUtm(search: string): void {
  const params = new URLSearchParams(search);
  const source = sanitizeAttribution(params.get("utm_source"), UTM_MAX);
  if (!source) return;
  try {
    sessionStorage.setItem(
      UTM_HOLD_KEY,
      JSON.stringify({
        source,
        campaign: sanitizeAttribution(params.get("utm_campaign"), UTM_MAX),
      }),
    );
  } catch {
    /* private mode */
  }
}

export function heldUtm(): { source: string; campaign: string } | null {
  try {
    const raw = sessionStorage.getItem(UTM_HOLD_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Record<string, unknown>;
    const source = sanitizeAttribution(typeof value.source === "string" ? value.source : "", UTM_MAX);
    if (!source) return null;
    return {
      source,
      campaign: sanitizeAttribution(typeof value.campaign === "string" ? value.campaign : "", UTM_MAX),
    };
  } catch {
    return null;
  }
}

export function parseTouch(raw: string | undefined | null): AcquisitionTouch | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (!value || typeof value !== "object") return null;
    return {
      source: sanitizeAttribution(typeof value.source === "string" ? value.source : "", UTM_MAX),
      campaign: sanitizeAttribution(typeof value.campaign === "string" ? value.campaign : "", UTM_MAX),
      referrer: sanitizeAttribution(typeof value.referrer === "string" ? value.referrer : "", REFERRER_MAX),
    };
  } catch {
    return null;
  }
}
