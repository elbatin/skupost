export function safeNextPath(value: string | null | undefined, fallback = "/generate"): string {
  if (!value) return fallback;
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (value.startsWith("\\")) return fallback;
  return value;
}
