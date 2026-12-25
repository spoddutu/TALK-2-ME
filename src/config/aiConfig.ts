export type AiMode = 'byok' | 'subscription';

/** Single switch for which AI billing modes the build exposes in Settings. */
export const AI_CONFIG = {
  allowedModes: ['byok', 'subscription'] as const satisfies readonly AiMode[],
  /** Optional non-secret subscription proxy URL (no API keys in the bundle). */
  subscriptionProxyUrl:
    process.env.EXPO_PUBLIC_AI_SUBSCRIPTION_PROXY_URL?.trim() ||
    process.env.EXPO_PUBLIC_AI_SUBSCRIPTION_RELAY_URL?.trim() ||
    null,
  /** Dev-only Gemini when subscription proxy is unset (__DEV__ in client). */
  devGeminiModel: 'gemini-2.0-flash',
  byok: {
    /** OpenAI-compatible chat completions endpoint for BYOK validation and requests. */
    chatCompletionsUrl: 'https://api.openai.com/v1/chat/completions',
    validationModel: 'gpt-4o-mini',
  },
} as const;

export function isAiModeAllowed(mode: AiMode): boolean {
  return (AI_CONFIG.allowedModes as readonly string[]).includes(mode);
}