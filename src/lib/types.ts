export type Meal = {
  id: string;
  name: string;
  calories: number;
  serving: string;
  createdAt: string;
};

export type AiConfig = {
  endpoint: string;
  model: string;
  apiKey: string;
};

export type FoodEstimate = {
  name: string;
  calories: number;
  serving: string;
  basis: 'product-label' | 'estimate';
  note: string;
};

export type FoodAnalysisInput =
  | { kind: 'photo'; base64Image: string; mimeType: string }
  | { kind: 'text'; description: string };

export const DEFAULT_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
export const DEFAULT_MODEL = 'gpt-4o-mini';
export const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
export const GEMINI_MODEL = 'gemini-3.8-flash';
export const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
export const LEGACY_GEMINI_MODEL = 'gemini-2.5-flash';
export const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_BASE_ENDPOINT = 'https://api.groq.com/openai/v1';
export const GROQ_MODEL = 'qwen/qwen3.8-27b';
export const DAILY_CALORIE_GOAL = 2000;
