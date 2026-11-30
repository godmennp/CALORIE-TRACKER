import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { clearAiConfig, loadAiConfig, saveAiConfig } from '../lib/storage';
import {
  DEFAULT_ENDPOINT,
  DEFAULT_MODEL,
  GEMINI_ENDPOINT,
  GEMINI_MODEL,
  GROQ_ENDPOINT,
  GROQ_MODEL,
} from '../lib/types';

type AiProvider = 'openai' | 'gemini' | 'groq' | 'custom';

function providerForEndpoint(endpoint: string): AiProvider {
  if (endpoint.includes('generativelanguage.googleapis.com')) return 'gemini';
  if (endpoint.includes('api.openai.com')) return 'openai';
  if (endpoint.includes('api.groq.com')) return 'groq';
  return 'custom';
}

export default function SettingsScreen() {
  const [provider, setProvider] = useState<AiProvider>('openai');
  const [endpoint, setEndpoint] = useState(DEFAULT_ENDPOINT);
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [apiKey, setApiKey] = useState('');
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [savedApiKey, setSavedApiKey] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadAiConfig()
      .then((config) => {
        setEndpoint(config.endpoint);
        setModel(config.model);
        setProvider(providerForEndpoint(config.endpoint));
        setSavedApiKey(config.apiKey);
        setHasSavedKey(Boolean(config.apiKey));
      })
      .catch((error: unknown) => {
        Alert.alert(
          'Could not load AI settings',
          error instanceof Error ? error.message : 'Please try again.',
        );
      })
      .finally(() => setIsLoading(false));
  }, []);

  function selectProvider(nextProvider: AiProvider) {
    setProvider(nextProvider);
    if (nextProvider === 'gemini') {
      setEndpoint(GEMINI_ENDPOINT);
      setModel(GEMINI_MODEL);
    } else if (nextProvider === 'groq') {
      setEndpoint(GROQ_ENDPOINT);
      setModel(GROQ_MODEL);
    } else if (nextProvider === 'openai') {
      setEndpoint(DEFAULT_ENDPOINT);
      setModel(DEFAULT_MODEL);
    }

    if (nextProvider !== provider) {
      setApiKey('');
      setSavedApiKey('');
      setHasSavedKey(false);
    }
  }

  async function handleSave() {
    const cleanEndpoint = endpoint.trim();
    const cleanModel = model.trim();
    const cleanApiKey = apiKey.trim() || savedApiKey;
    let parsedEndpoint: URL;
    try {
      parsedEndpoint = new URL(cleanEndpoint);
    } catch {
      Alert.alert('Check the endpoint URL', 'Enter a complete URL for your vision chat-completions API.');
      return;
    }
    if (!['https:', 'http:'].includes(parsedEndpoint.protocol) || !cleanModel || !cleanApiKey) {
      Alert.alert('Complete your AI setup', 'Add a valid HTTP(S) endpoint, model name, and API key.');
      return;
    }

    setIsSaving(true);
    try {
      await saveAiConfig({ endpoint: cleanEndpoint, model: cleanModel, apiKey: cleanApiKey });
      setSavedApiKey(cleanApiKey);
      setApiKey('');
      setHasSavedKey(true);
      Alert.alert('Settings saved', 'Your API key is stored securely on this device.', [
        { text: 'Done', onPress: () => router.back() },
      ]);
    } catch {
      Alert.alert('Could not save settings', 'Your AI settings were not saved. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleClearKey() {
    try {
      await clearAiConfig();
      setProvider('openai');
      setEndpoint(DEFAULT_ENDPOINT);
      setModel(DEFAULT_MODEL);
      setApiKey('');
      setSavedApiKey('');
      setHasSavedKey(false);
    } catch {
      Alert.alert('Could not clear the API key', 'Please try again.');
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>‹  Back</Text>
          </Pressable>
          <Text style={styles.eyebrow}>PERSONALIZE YOUR TRACKER</Text>
          <Text style={styles.title}>AI setup</Text>
          <Text style={styles.intro}>
            Choose an AI provider for meal photos. Your API key stays on this device.
          </Text>

          {isLoading ? (
            <ActivityIndicator color="#2f7457" style={styles.loader} />
          ) : (
            <View style={styles.form}>
              <Text style={styles.label}>AI PROVIDER</Text>
              <View style={styles.providerChoices}>
                {([
                  ['openai', 'OpenAI'],
                  ['gemini', 'Gemini'],
                  ['groq', 'Groq'],
                  ['custom', 'Custom'],
                ] as const).map(([value, title]) => (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: provider === value }}
                    onPress={() => selectProvider(value)}
                    style={[styles.providerChoice, provider === value && styles.providerChoiceSelected]}
                  >
                    <Text
                      style={[
                        styles.providerChoiceText,
                        provider === value && styles.providerChoiceTextSelected,
                      ]}
                    >
                      {title}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.helper}>
                {provider === 'gemini'
                  ? 'Using Gemini’s OpenAI-compatible API. Get your key from Google AI Studio.'
                  : provider === 'openai'
                    ? 'Using OpenAI. Your key must be an OpenAI API key.'
                    : provider === 'groq'
                      ? 'Using Groq’s vision API. The chat-completions URL and Qwen vision model are filled in.'
                      : 'Enter a compatible provider endpoint, model, and API key below.'}
              </Text>

              {provider === 'custom' && (
                <>
                  <Text style={styles.label}>API ENDPOINT</Text>
                  <TextInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    value={endpoint}
                    onChangeText={setEndpoint}
                    placeholder={DEFAULT_ENDPOINT}
                    style={styles.input}
                  />
                  <Text style={styles.helper}>
                    Use the full URL for your provider’s chat-completions endpoint.
                  </Text>
                </>
              )}

              <Text style={styles.label}>VISION MODEL</Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                value={model}
                onChangeText={setModel}
                placeholder={DEFAULT_MODEL}
                style={styles.input}
              />

              <Text style={styles.label}>API KEY</Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                value={apiKey}
                onChangeText={setApiKey}
                placeholder={
                  hasSavedKey
                    ? 'Key saved securely · enter a new key to replace'
                    : provider === 'gemini'
                      ? 'Paste your Google AI Studio API key'
                      : provider === 'groq'
                        ? 'Paste your Groq API key'
                          : 'Paste your API key'
                }
                style={styles.input}
              />
              <Text style={styles.helper}>
                Meal photos are sent to this endpoint only when you choose to analyze them.
              </Text>

              <Pressable
                accessibilityRole="button"
                disabled={isSaving}
                onPress={() => void handleSave()}
                style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, isSaving && styles.disabled]}
              >
                {isSaving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Save AI settings</Text>}
              </Pressable>
              {hasSavedKey && (
                <Pressable onPress={() => void handleClearKey()} style={styles.clearButton}>
                  <Text style={styles.clearText}>Remove saved AI settings</Text>
                </Pressable>
              )}
            </View>
          )}

          <View style={styles.noteCard}>
            <Text style={styles.noteTitle}>A note on estimates</Text>
            <Text style={styles.noteText}>
              Calories from a photo are approximate and depend on portion size and ingredients. Check and edit each estimate before adding it to your log.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f7f8f3' },
  keyboard: { flex: 1 },
  container: { paddingHorizontal: 22, paddingTop: 9, paddingBottom: 32 },
  backButton: { alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 14, marginBottom: 20 },
  backText: { color: '#347457', fontSize: 15, fontWeight: '600' },
  eyebrow: { color: '#789080', fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#1b3026', fontSize: 30, fontWeight: '700', marginTop: 6 },
  intro: { color: '#78877d', fontSize: 13, lineHeight: 20, marginTop: 9, marginBottom: 25 },
  loader: { marginTop: 34 },
  form: { backgroundColor: '#fff', padding: 18, borderRadius: 20 },
  label: { color: '#75877b', fontSize: 9, fontWeight: '700', letterSpacing: 1.2, marginBottom: 7, marginTop: 12 },
  providerChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  providerChoice: { flex: 1, minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: '#e5eae4', alignItems: 'center', justifyContent: 'center' },
  providerChoiceSelected: { backgroundColor: '#edf5e6', borderColor: '#2f7457' },
  providerChoiceText: { color: '#728077', fontSize: 12, fontWeight: '600' },
  providerChoiceTextSelected: { color: '#2f7457' },
  input: { minHeight: 47, borderWidth: 1, borderColor: '#e5eae4', borderRadius: 12, color: '#263b2e', fontSize: 13, paddingHorizontal: 12 },
  helper: { color: '#8d9991', fontSize: 10, lineHeight: 15, marginTop: 6 },
  saveButton: { minHeight: 49, borderRadius: 15, backgroundColor: '#2f7457', alignItems: 'center', justifyContent: 'center', marginTop: 23 },
  saveButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.6 },
  clearButton: { alignItems: 'center', paddingVertical: 14 },
  clearText: { color: '#a14f48', fontSize: 12, fontWeight: '600' },
  noteCard: { backgroundColor: '#edf3e8', borderRadius: 17, padding: 16, marginTop: 19 },
  noteTitle: { color: '#345641', fontSize: 13, fontWeight: '700', marginBottom: 5 },
  noteText: { color: '#6f8174', fontSize: 11, lineHeight: 17 },
});
