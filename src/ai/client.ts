import { AI_CONFIG, type AiMode, isAiModeAllowed } from '@/src/config/aiConfig';
import {
  getByokApiKey,
  getStoredAiMode,
} from '@/src/services/security';

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type AiCompletionResult =
  | { ok: true; text: string; source: 'byok' | 'subscription' | 'local' }
  | { ok: false; error: string; source: 'none' };

type OpenAiStyleResponse = {
  choices?: { message?: { content?: string | null } }[];
  error?: { message?: string };
};

type GeminiGenerateResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  error?: { message?: string };
};

function devGeminiApiKey(): string | null {
  if (!__DEV__) {
    return null;
  }
  if (AI_CONFIG.subscriptionProxyUrl) {
    return null;
  }
  const key = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  return key || null;
}

async function postChatCompletions(
  url: string,
  apiKey: string,
  body: Record<string, unknown>,
): Promise<OpenAiStyleResponse> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  const json = (await response.json()) as OpenAiStyleResponse;
  if (!response.ok) {
    const message =
      json.error?.message ?? `Request failed (${response.status})`;
    throw new Error(message);
  }
  return json;
}

async function postGeminiGenerateContent(
  apiKey: string,
  messages: ChatMessage[],
): Promise<GeminiGenerateResponse> {
  const system = messages.find((m) => m.role === 'system')?.content;
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

  const body: Record<string, unknown> = {
    contents: contents.length > 0 ? contents : [{ role: 'user', parts: [{ text: 'Hello' }] }],
  };
  if (system) {
    body.systemInstruction = { parts: [{ text: system }] };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${AI_CONFIG.devGeminiModel}:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(body),
  });

  const json = (await response.json()) as GeminiGenerateResponse;
  if (!response.ok) {
    const message =
      json.error?.message ?? `Gemini request failed (${response.status})`;
    throw new Error(message);
  }
  return json;
}

/** Single-token probe to verify a user-supplied BYOK key without storing invalid keys. */
export async function validateByokApiKey(
  apiKey: string,
): Promise<{ valid: boolean; error?: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { valid: false, error: 'API key is empty.' };
  }
  if (!isAiModeAllowed('byok')) {
    return { valid: false, error: 'BYOK is not enabled for this build.' };
  }

  try {
    await postChatCompletions(AI_CONFIG.byok.chatCompletionsUrl, trimmed, {
      model: AI_CONFIG.byok.validationModel,
      max_tokens: 1,
      messages: [{ role: 'user', content: 'ping' }],
    });
    return { valid: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Validation failed.';
    return { valid: false, error: message };
  }
}

async function completeWithByok(
  messages: ChatMessage[],
): Promise<AiCompletionResult> {
  const apiKey = await getByokApiKey();
  if (!apiKey?.trim()) {
    return {
      ok: false,
      error: 'No API key saved. Add one in Settings.',
      source: 'none',
    };
  }

  try {
    const json = await postChatCompletions(
      AI_CONFIG.byok.chatCompletionsUrl,
      apiKey,
      {
        model: AI_CONFIG.byok.validationModel,
        messages,
        max_tokens: 512,
      },
    );
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) {
      return { ok: false, error: 'Empty model response.', source: 'none' };
    }
    return { ok: true, text, source: 'byok' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'BYOK request failed.';
    return { ok: false, error: message, source: 'none' };
  }
}

async function completeWithGeminiDev(
  messages: ChatMessage[],
): Promise<AiCompletionResult> {
  const apiKey = devGeminiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      error: 'Set EXPO_PUBLIC_GEMINI_API_KEY in .env.local for dev subscription.',
      source: 'none',
    };
  }

  try {
    const json = await postGeminiGenerateContent(apiKey, messages);
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) {
      return { ok: false, error: 'Empty Gemini response.', source: 'none' };
    }
    return { ok: true, text, source: 'subscription' };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gemini request failed.';
    return { ok: false, error: message, source: 'none' };
  }
}

/** Subscription billing — proxy stub; dev uses Gemini when proxy URL is unset. */
async function completeWithSubscription(
  messages: ChatMessage[],
): Promise<AiCompletionResult> {
  if (AI_CONFIG.subscriptionProxyUrl) {
    return {
      ok: false,
      error: 'Subscription proxy is not wired yet.',
      source: 'none',
    };
  }

  if (__DEV__) {
    return completeWithGeminiDev(messages);
  }

  return {
    ok: false,
    error: 'Subscription is not available in production builds yet.',
    source: 'none',
  };
}

function localFallback(messages: ChatMessage[]): AiCompletionResult {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  return {
    ok: true,
    text:
      lastUser?.content != null
        ? `Offline mode: I heard "${lastUser.content.slice(0, 200)}". Configure AI in Settings when you're back online.`
        : 'Offline mode: Configure AI in Settings or add your API key to continue.',
    source: 'local',
  };
}

export async function resolveActiveAiMode(): Promise<AiMode | null> {
  const stored = await getStoredAiMode();
  return stored;
}

export type ActiveAIClient = {
  completeChat: typeof completeChat;
  resolveActiveAiMode: typeof resolveActiveAiMode;
};

/** Phase 1+ screens use this instead of importing provider details directly. */
export function getActiveAIClient(): ActiveAIClient {
  return {
    completeChat,
    resolveActiveAiMode,
  };
}

/**
 * Routes chat completions through the configured provider, with offline/local fallback.
 */
export async function completeChat(
  messages: ChatMessage[],
  modeOverride?: AiMode,
): Promise<AiCompletionResult> {
  const mode = modeOverride ?? (await resolveActiveAiMode());

  if (mode === 'byok' && isAiModeAllowed('byok')) {
    const result = await completeWithByok(messages);
    if (result.ok) {
      return result;
    }
    return localFallback(messages);
  }

  if (mode === 'subscription' && isAiModeAllowed('subscription')) {
    const result = await completeWithSubscription(messages);
    if (result.ok) {
      return result;
    }
    return localFallback(messages);
  }

  return localFallback(messages);
}