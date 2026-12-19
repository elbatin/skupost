function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function supabasePublicConfig(): { url: string; publishableKey: string } | null {
  const url = optional(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const publishableKey = optional(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}

export function requireSupabasePublicConfig(): { url: string; publishableKey: string } {
  const config = supabasePublicConfig();
  if (!config) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }
  return config;
}
