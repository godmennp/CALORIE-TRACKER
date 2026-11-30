import {
  AiConfig,
  FoodAnalysisInput,
  FoodEstimate,
  GEMINI_FALLBACK_MODEL,
} from './types';

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readMessageContent(payload: unknown): string {
  const root = record(payload);
  const choices = root?.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error('The AI response did not contain a result. Check the endpoint and model settings.');
  }
  const message = record(record(choices[0])?.message);
  if (typeof message?.content !== 'string') {
    throw new Error('The AI response was not in the expected text format.');
  }
  return message.content;
}

function getErrorMessage(payload: unknown): string | null {
  const root = record(payload);
  const error = record(root?.error);
  for (const candidate of [
    error?.message,
    typeof root?.error === 'string' ? root.error : null,
    root?.message,
    error?.status,
    root?.status,
  ]) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  return null;
}

function shouldRetry(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function retryDelay(response: Response, attempt: number): number {
  const retryAfter = response.headers.get('Retry-After');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const retryAt = Date.parse(retryAfter);
    const serverDelay = Number.isFinite(seconds) ? seconds * 1000 : retryAt - Date.now();
    if (Number.isFinite(serverDelay) && serverDelay > 0) return Math.min(serverDelay, 10000);
  }
  return 1000 * 2 ** attempt + Math.floor(Math.random() * 500);
}

class AiHttpError extends Error {
  constructor(
    readonly status: number,
    message: string | null,
    readonly retryDelayMs: number,
  ) {
    super(message ?? '');
  }
}

function providerName(endpoint: string): string {
  if (endpoint.includes('generativelanguage.googleapis.com')) return 'Gemini';
  if (endpoint.includes('api.openai.com')) return 'OpenAI';
  return 'AI provider';
}

function parseEstimate(content: string): FoodEstimate {
  const jsonContent = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let value: unknown;
  try {
    value = JSON.parse(jsonContent);
  } catch {
    throw new Error('The AI could not return a readable food estimate. Try another photo.');
  }

  const result = record(value);
  if (
    !result ||
    typeof result.name !== 'string' ||
    typeof result.serving !== 'string' ||
    (result.basis !== 'product-label' && result.basis !== 'estimate') ||
    typeof result.note !== 'string' ||
    typeof result.calories !== 'number' ||
    !Number.isFinite(result.calories) ||
    result.calories < 1 ||
    result.calories > 5000
  ) {
    throw new Error('The AI estimate is missing valid food or calorie details. Try another photo.');
  }
  return {
    name: result.name.trim().slice(0, 80),
    serving: result.serving.trim().slice(0, 100),
    calories: Math.round(result.calories),
    basis: result.basis,
    note: result.note.trim().slice(0, 180),
  };
}

export async function estimateFoodCalories(
  config: AiConfig,
  input: FoodAnalysisInput,
  attempt = 0,
  usingFallbackModel = false,
): Promise<FoodEstimate> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  const prompt =
    input.kind === 'photo'
      ? 'Estimate calories for the visible food and portion. Identify any recognizable branded product and use known product-label information only when confident.'
      : `Find calories for this food or product: "${input.description}". For packaged branded food, use known manufacturer nutrition-label calories for the exact product and serving only if you are confident. Do not invent exact label values or claim you checked a live database. If the variant, country, or package size is unclear, state your assumption and mark it as an estimate.`;
  const systemPrompt =
    'Return only a JSON object with exactly these fields: name (short food or product name), calories (whole-number kcal for the serving), serving (portion this value applies to), basis ("product-label" only when a reliable known package-label value applies, otherwise "estimate"), and note (briefly explain the value, including any assumed flavor, market, or package size). Be transparent about uncertainty. A model-recalled product value is not live-verified; the user must verify it against their package.';
  const userContent =
    input.kind === 'photo'
      ? [
          { type: 'text', text: prompt },
          {
            type: 'image_url',
            image_url: {
              url: `data:${input.mimeType};base64,${input.base64Image}`,
            },
          },
        ]
      : prompt;

  try {
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        max_tokens: 250,
      }),
      signal: controller.signal,
    });

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('The AI endpoint returned an unreadable response. Check its URL and settings.');
    }
    if (!response.ok) {
      const message = getErrorMessage(payload);
      if (shouldRetry(response.status)) {
        throw new AiHttpError(response.status, message, retryDelay(response, attempt));
      }
      if (response.status === 401) {
        const provider = config.endpoint.includes('generativelanguage.googleapis.com')
          ? 'Gemini'
          : config.endpoint.includes('api.openai.com')
            ? 'OpenAI'
            : 'AI provider';
        throw new Error(
          `${provider} rejected the API key. Check that the selected provider, endpoint, and API key are all from the same provider.`,
        );
      }
      if (response.status === 404 && config.endpoint.includes('generativelanguage.googleapis.com')) {
        throw new Error(
          `Gemini returned 404${message ? `: ${message}` : '.'} Check that AI Setup is set to Gemini and the model is available for your API key. The current recommended model is ${config.model}.`,
        );
      }
      if (response.status === 404 && config.endpoint.includes('api.groq.com')) {
        throw new Error(
          `Groq returned 404${message ? `: ${message}` : '.'} Use the full chat-completions URL ending in /openai/v1/chat/completions and a vision model such as qwen/qwen3.8-27b.`,
        );
      }
      throw new Error(`AI request failed (${response.status})${message ? `: ${message}` : '.'}`);
    }

    return parseEstimate(readMessageContent(payload));
  } catch (error) {
    if (error instanceof AiHttpError) {
      if (attempt < 2) {
        clearTimeout(timeout);
        await new Promise((resolve) => setTimeout(resolve, error.retryDelayMs));
        return estimateFoodCalories(config, input, attempt + 1, usingFallbackModel);
      }
      if (error.status === 503 && config.endpoint.includes('generativelanguage.googleapis.com')) {
        if (!usingFallbackModel && config.model !== GEMINI_FALLBACK_MODEL) {
          return estimateFoodCalories(
            { ...config, model: GEMINI_FALLBACK_MODEL },
            input,
            0,
            true,
          );
        }
        throw new Error(
          `Gemini is temporarily unavailable (503) after trying ${usingFallbackModel ? `the fallback model ${config.model}` : config.model}.${error.message ? ` ${error.message}` : ''} This is a temporary Gemini service issue, not an API-key error. Try again in a minute.`,
        );
      }
      throw new Error(
        `AI request failed (${error.status}) after 3 attempts${error.message ? `: ${error.message}` : '. Try again in a minute.'}`,
      );
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('The AI request timed out. Check your connection and try again.');
    }
    if (error instanceof Error) throw error;
    throw new Error('Could not reach the AI endpoint. Check your connection and try again.');
  } finally {
    clearTimeout(timeout);
  }
}
