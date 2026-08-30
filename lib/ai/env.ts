function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export const aiEnv = {
  grokBaseUrl: optional(process.env.GROK_BASE_URL),
  claudeProxyBaseUrl: optional(process.env.CLAUDE_PROXY_BASE_URL),
  proxyApiKey: optional(process.env.PROXY_API_KEY),
};
