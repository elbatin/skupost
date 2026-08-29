function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

export const publicEnv = {
  supabaseUrl: required(
    "NEXT_PUBLIC_SUPABASE_URL",
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  ),
  supabasePublishableKey: required(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  ),
};

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export const serverEnv = {
  supabaseServiceRoleKey: required(
    "SUPABASE_SERVICE_ROLE_KEY",
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  ),
};

export const aiEnv = {
  grokBaseUrl: optional(process.env.GROK_BASE_URL),
  claudeProxyBaseUrl: optional(process.env.CLAUDE_PROXY_BASE_URL),
  proxyApiKey: optional(process.env.PROXY_API_KEY),
  aiApiKey: optional(process.env.AI_API_KEY),
  aiModel: optional(process.env.AI_MODEL),
  aiBaseUrl: optional(process.env.AI_BASE_URL),
};
