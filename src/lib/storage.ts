import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {
  AiConfig,
  DEFAULT_ENDPOINT,
  DEFAULT_MODEL,
  GEMINI_MODEL,
  GROQ_BASE_ENDPOINT,
  GROQ_ENDPOINT,
  GROQ_MODEL,
  LEGACY_GEMINI_MODEL,
  Meal,
} from './types';

const MEALS_STORAGE_KEY = 'calorie-tracker.meals';
const AI_CONFIG_STORAGE_KEY = 'calorie-tracker.ai-config';

function isMeal(value: unknown): value is Meal {
  if (!value || typeof value !== 'object') return false;
  const meal = value as Record<string, unknown>;
  return (
    typeof meal.id === 'string' &&
    typeof meal.name === 'string' &&
    typeof meal.calories === 'number' &&
    Number.isFinite(meal.calories) &&
    typeof meal.serving === 'string' &&
    typeof meal.createdAt === 'string'
  );
}

export async function loadMeals(): Promise<Meal[]> {
  const saved = await AsyncStorage.getItem(MEALS_STORAGE_KEY);
  if (saved === null) return [];

  const parsed: unknown = JSON.parse(saved);
  if (!Array.isArray(parsed) || !parsed.every(isMeal)) {
    throw new Error('Saved meal history is invalid. Clear app data to start a fresh log.');
  }
  return parsed;
}

export async function saveMeals(meals: Meal[]): Promise<void> {
  await AsyncStorage.setItem(MEALS_STORAGE_KEY, JSON.stringify(meals));
}

export async function loadAiConfig(): Promise<AiConfig> {
  const saved = await SecureStore.getItemAsync(AI_CONFIG_STORAGE_KEY);
  if (saved === null) {
    return { endpoint: DEFAULT_ENDPOINT, model: DEFAULT_MODEL, apiKey: '' };
  }

  const parsed: unknown = JSON.parse(saved);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Saved AI settings are invalid. Please reset them in Settings.');
  }
  const config = parsed as Record<string, unknown>;
  if (
    typeof config.endpoint !== 'string' ||
    typeof config.model !== 'string' ||
    typeof config.apiKey !== 'string'
  ) {
    throw new Error('Saved AI settings are incomplete. Please reset them in Settings.');
  }
  const isLegacyGeminiDefault =
    config.endpoint.includes('generativelanguage.googleapis.com') &&
    config.model === LEGACY_GEMINI_MODEL;
  const isGroqBaseEndpoint = config.endpoint.replace(/\/+$/, '') === GROQ_BASE_ENDPOINT;
  return {
    endpoint: isGroqBaseEndpoint ? GROQ_ENDPOINT : config.endpoint,
    model:
      isLegacyGeminiDefault
        ? GEMINI_MODEL
        : isGroqBaseEndpoint && config.model === DEFAULT_MODEL
          ? GROQ_MODEL
          : config.model,
    apiKey: config.apiKey,
  };
}

export async function saveAiConfig(config: AiConfig): Promise<void> {
  await SecureStore.setItemAsync(AI_CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export async function clearAiConfig(): Promise<void> {
  await SecureStore.deleteItemAsync(AI_CONFIG_STORAGE_KEY);
}
