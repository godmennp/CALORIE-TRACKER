import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { estimateFoodCalories } from '../lib/foodAnalysis';
import { loadAiConfig, loadMeals, saveMeals } from '../lib/storage';
import { DAILY_CALORIE_GOAL, FoodAnalysisInput, FoodEstimate, Meal } from '../lib/types';

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatTime(dateString: string): string {
  return new Date(dateString).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export default function HomeScreen() {
  const [meals, setMeals] = useState<Meal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [estimate, setEstimate] = useState<FoodEstimate | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftServing, setDraftServing] = useState('');
  const [draftCalories, setDraftCalories] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [foodDescription, setFoodDescription] = useState('');

  const refreshMeals = useCallback(async () => {
    try {
      setMeals(await loadMeals());
    } catch (error) {
      Alert.alert('Could not load your food log', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshMeals();
    }, [refreshMeals]),
  );

  const todayMeals = useMemo(
    () => meals.filter((meal) => dateKey(new Date(meal.createdAt)) === dateKey(new Date())),
    [meals],
  );
  const caloriesToday = todayMeals.reduce((total, meal) => total + meal.calories, 0);
  const remaining = Math.max(DAILY_CALORIE_GOAL - caloriesToday, 0);
  const progress = Math.min(caloriesToday / DAILY_CALORIE_GOAL, 1);
  const today = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });

  async function requestFoodEstimate(input: FoodAnalysisInput) {
    const config = await loadAiConfig();
    if (!config.apiKey.trim()) {
      Alert.alert('Set up your AI first', 'Add an API key in Settings before looking up food.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => router.push('/settings') },
      ]);
      return;
    }

    setEstimate(null);
    setIsAnalyzing(true);
    const foodEstimate = await estimateFoodCalories(config, input);
    setEstimate(foodEstimate);
    setDraftName(foodEstimate.name);
    setDraftServing(foodEstimate.serving);
    setDraftCalories(String(foodEstimate.calories));
  }

  async function chooseMealPhoto(source: 'camera' | 'library') {
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Camera access needed', 'Allow camera access to take a meal photo.');
          return;
        }
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.7,
              base64: true,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.7,
              base64: true,
            });

      if (result.canceled) return;
      const photo = result.assets[0];
      if (!photo?.base64) {
        throw new Error('The selected photo could not be read. Please choose another image.');
      }

      setSelectedImage(photo.uri);
      await requestFoodEstimate({
        kind: 'photo',
        base64Image: photo.base64,
        mimeType: photo.mimeType || 'image/jpeg',
      });
    } catch (error) {
      setSelectedImage(null);
      Alert.alert(
        'Could not analyze this meal',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function lookUpFoodByName() {
    const description = foodDescription.trim();
    if (!description) {
      Alert.alert('Describe your food', 'Enter a food or product name before looking it up.');
      return;
    }

    try {
      setSelectedImage(null);
      await requestFoodEstimate({ kind: 'text', description });
    } catch (error) {
      setSelectedImage(null);
      Alert.alert(
        'Could not look up this food',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function addEstimatedMeal() {
    const calories = Number(draftCalories);
    if (
      !draftName.trim() ||
      !draftServing.trim() ||
      !Number.isFinite(calories) ||
      calories < 1 ||
      calories > 5000
    ) {
      Alert.alert('Check your estimate', 'Enter a food name, serving size, and a calorie amount from 1 to 5,000.');
      return;
    }

    const meal: Meal = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: draftName.trim(),
      serving: draftServing.trim(),
      calories: Math.round(calories),
      createdAt: new Date().toISOString(),
    };
    const nextMeals = [meal, ...meals];
    try {
      await saveMeals(nextMeals);
      setMeals(nextMeals);
      setEstimate(null);
      setSelectedImage(null);
      setFoodDescription('');
    } catch {
      Alert.alert('Could not save your meal', 'Your estimate was not added. Please try again.');
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>YOUR DAILY JOURNAL</Text>
            <Text style={styles.date}>{today}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="AI settings"
            onPress={() => router.push('/settings')}
            style={styles.settingsButton}
          >
            <Text style={styles.settingsIcon}>⚙</Text>
          </Pressable>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.summaryLabel}>EAT WELL, FEEL WELL</Text>
              <Text style={styles.summaryTitle}>Today’s calories</Text>
            </View>
            <View style={styles.leafBadge}><Text style={styles.leaf}>✳</Text></View>
          </View>
          <View style={styles.calorieRow}>
            <Text style={styles.calorieTotal}>{caloriesToday.toLocaleString()}</Text>
            <Text style={styles.calorieGoal}>/ {DAILY_CALORIE_GOAL.toLocaleString()} kcal</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>
          <Text style={styles.remainingText}>
            {remaining > 0 ? `${remaining.toLocaleString()} kcal left for today` : 'Daily goal reached'}
          </Text>
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Add a meal</Text>
            <Text style={styles.sectionSubtitle}>Take a photo for a quick calorie estimate</Text>
          </View>
        </View>

        <View style={styles.photoCard}>
          <View style={styles.photoMark}><Text style={styles.cameraGlyph}>◎</Text></View>
          <Text style={styles.photoTitle}>What’s on your plate?</Text>
          <Text style={styles.photoDescription}>
            Your AI estimates calories from a photo. Review the result before it’s added.
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={isAnalyzing}
            onPress={() => void chooseMealPhoto('camera')}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, isAnalyzing && styles.disabled]}
          >
            {isAnalyzing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryButtonText}>Take a food photo</Text>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={isAnalyzing}
            onPress={() => void chooseMealPhoto('library')}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Choose from gallery</Text>
          </Pressable>
          <Text style={styles.privacyNote}>Photo is sent only to the AI endpoint you configure.</Text>
        </View>

        <View style={styles.textLookupCard}>
          <Text style={styles.lookupTitle}>Or look it up by name</Text>
          <Text style={styles.lookupDescription}>
            Include the brand, flavor, and pack size for packaged food.
          </Text>
          <TextInput
            accessibilityLabel="Food or product name"
            autoCapitalize="sentences"
            value={foodDescription}
            onChangeText={setFoodDescription}
            onSubmitEditing={() => void lookUpFoodByName()}
            placeholder="e.g. Buldak Carbonara ramen, 1 packet"
            returnKeyType="search"
            editable={!isAnalyzing}
            style={styles.lookupInput}
          />
          <Pressable
            accessibilityRole="button"
            disabled={isAnalyzing}
            onPress={() => void lookUpFoodByName()}
            style={({ pressed }) => [
              styles.lookupButton,
              pressed && styles.pressed,
              isAnalyzing && styles.disabled,
            ]}
          >
            <Text style={styles.lookupButtonText}>Find calories</Text>
          </Pressable>
        </View>

        {isAnalyzing && (
          <View style={styles.analyzingCard}>
            {selectedImage ? <Image source={{ uri: selectedImage }} style={styles.previewImage} /> : null}
            <ActivityIndicator color="#2f7457" />
            <Text style={styles.analyzingText}>Estimating your meal…</Text>
          </View>
        )}

        {estimate && !isAnalyzing && (
          <View style={styles.reviewCard}>
            <View style={styles.reviewHeading}>
              <Text style={styles.sectionTitle}>Review estimate</Text>
              <Pressable onPress={() => { setEstimate(null); setSelectedImage(null); }}>
                <Text style={styles.dismissText}>Discard</Text>
              </Pressable>
            </View>
            {selectedImage ? <Image source={{ uri: selectedImage }} style={styles.reviewImage} /> : null}
            <Text style={styles.inputLabel}>FOOD</Text>
            <TextInput value={draftName} onChangeText={setDraftName} style={styles.input} />
            <Text style={styles.inputLabel}>SERVING</Text>
            <TextInput value={draftServing} onChangeText={setDraftServing} style={styles.input} />
            <Text style={styles.inputLabel}>CALORIES (KCAL)</Text>
            <TextInput
              value={draftCalories}
              onChangeText={setDraftCalories}
              keyboardType="number-pad"
              style={styles.input}
            />
            <Text style={styles.estimateDisclaimer}>
              {estimate.basis === 'product-label'
                ? `AI-recalled product-label value; verify it on your package. ${estimate.note}`
                : `AI estimate — check the product and serving size. ${estimate.note}`}
            </Text>
            <Pressable onPress={() => void addEstimatedMeal()} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Add to today’s log</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Today’s log</Text>
            <Text style={styles.sectionSubtitle}>{todayMeals.length} {todayMeals.length === 1 ? 'meal' : 'meals'} recorded</Text>
          </View>
          <Text style={styles.logTotal}>{caloriesToday.toLocaleString()} kcal</Text>
        </View>

        {isLoading ? (
          <ActivityIndicator color="#2f7457" style={styles.listLoader} />
        ) : todayMeals.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>◌</Text>
            <Text style={styles.emptyTitle}>Your log starts here</Text>
            <Text style={styles.emptyText}>Add your first meal to see your day take shape.</Text>
          </View>
        ) : (
          <View style={styles.mealList}>
            {todayMeals.map((meal) => (
              <View key={meal.id} style={styles.mealRow}>
                <View style={styles.mealIcon}><Text style={styles.mealIconText}>✳</Text></View>
                <View style={styles.mealDetails}>
                  <Text style={styles.mealName}>{meal.name}</Text>
                  <Text style={styles.mealMeta}>{meal.serving} · {formatTime(meal.createdAt)}</Text>
                </View>
                <Text style={styles.mealCalories}>{meal.calories} <Text style={styles.kcalSmall}>kcal</Text></Text>
              </View>
            ))}
          </View>
        )}
        <Text style={styles.footerNote}>Calorie estimates are for general awareness, not medical advice.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f7f8f3' },
  container: { paddingHorizontal: 22, paddingTop: 10, paddingBottom: 36 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  eyebrow: { color: '#789080', fontSize: 10, fontWeight: '700', letterSpacing: 1.7 },
  date: { color: '#182b22', fontSize: 16, fontWeight: '600', marginTop: 5 },
  settingsButton: { width: 44, height: 44, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  settingsIcon: { color: '#2f7457', fontSize: 21 },
  summaryCard: { backgroundColor: '#234c3a', borderRadius: 24, padding: 22, marginBottom: 30 },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { color: '#b8d5c3', fontSize: 9, fontWeight: '700', letterSpacing: 1.5 },
  summaryTitle: { color: '#fff', fontSize: 21, fontWeight: '700', marginTop: 5 },
  leafBadge: { height: 42, width: 42, borderRadius: 15, backgroundColor: '#39664f', alignItems: 'center', justifyContent: 'center' },
  leaf: { color: '#d8f1ba', fontSize: 22 },
  calorieRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 19, marginBottom: 13 },
  calorieTotal: { color: '#fff', fontSize: 39, fontWeight: '700', letterSpacing: -1 },
  calorieGoal: { color: '#c4d6ca', fontSize: 14, marginLeft: 8 },
  progressTrack: { height: 7, borderRadius: 8, backgroundColor: '#446955', overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#c0e79a', borderRadius: 8 },
  remainingText: { color: '#d0e0d6', fontSize: 12, marginTop: 11 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sectionTitle: { color: '#1b3026', fontSize: 19, fontWeight: '700' },
  sectionSubtitle: { color: '#8a978e', fontSize: 12, marginTop: 4 },
  photoCard: { backgroundColor: '#fff', borderRadius: 22, alignItems: 'center', paddingHorizontal: 20, paddingTop: 22, paddingBottom: 17, marginBottom: 29 },
  textLookupCard: { backgroundColor: '#fff', borderRadius: 20, padding: 18, marginTop: -13, marginBottom: 28 },
  lookupTitle: { color: '#20382b', fontWeight: '700', fontSize: 15 },
  lookupDescription: { color: '#829087', fontSize: 11, lineHeight: 16, marginTop: 5, marginBottom: 12 },
  lookupInput: { minHeight: 47, borderWidth: 1, borderColor: '#e5eae4', borderRadius: 12, color: '#263b2e', fontSize: 13, paddingHorizontal: 12 },
  lookupButton: { minHeight: 44, borderRadius: 13, backgroundColor: '#edf5e6', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  lookupButtonText: { color: '#2f7457', fontSize: 13, fontWeight: '700' },
  photoMark: { width: 52, height: 52, borderRadius: 19, backgroundColor: '#edf5e6', alignItems: 'center', justifyContent: 'center', marginBottom: 11 },
  cameraGlyph: { color: '#2f7457', fontSize: 29, lineHeight: 34 },
  photoTitle: { color: '#20382b', fontWeight: '700', fontSize: 17 },
  photoDescription: { color: '#829087', textAlign: 'center', fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 17 },
  primaryButton: { minHeight: 48, borderRadius: 15, backgroundColor: '#2f7457', width: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.6 },
  primaryButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  secondaryButton: { minHeight: 44, width: '100%', alignItems: 'center', justifyContent: 'center', marginTop: 5 },
  secondaryButtonText: { color: '#347457', fontSize: 13, fontWeight: '700' },
  privacyNote: { color: '#9aa59d', fontSize: 10, textAlign: 'center', marginTop: 5 },
  analyzingCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginTop: -14, marginBottom: 24, alignItems: 'center', gap: 10 },
  previewImage: { width: '100%', height: 150, borderRadius: 12, marginBottom: 4 },
  analyzingText: { color: '#567061', fontSize: 13 },
  reviewCard: { backgroundColor: '#fff', borderRadius: 20, padding: 17, marginBottom: 28 },
  reviewHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 13 },
  dismissText: { color: '#74877b', fontSize: 13, fontWeight: '600' },
  reviewImage: { width: '100%', height: 170, borderRadius: 14, marginBottom: 16 },
  inputLabel: { color: '#819087', fontSize: 9, fontWeight: '700', letterSpacing: 1.1, marginBottom: 6, marginTop: 9 },
  input: { borderWidth: 1, borderColor: '#e6ebe5', borderRadius: 12, color: '#20382b', fontSize: 14, paddingHorizontal: 12, paddingVertical: 11 },
  estimateDisclaimer: { color: '#8a978e', fontSize: 11, lineHeight: 16, marginVertical: 13 },
  logTotal: { color: '#2f7457', fontSize: 12, fontWeight: '700' },
  listLoader: { marginVertical: 28 },
  emptyState: { backgroundColor: '#fff', borderRadius: 20, alignItems: 'center', padding: 25, marginTop: 2 },
  emptyIcon: { color: '#90af91', fontSize: 28, marginBottom: 8 },
  emptyTitle: { color: '#294637', fontSize: 14, fontWeight: '700' },
  emptyText: { color: '#8a978e', fontSize: 12, marginTop: 5, textAlign: 'center' },
  mealList: { backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 15 },
  mealRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#f0f2ee' },
  mealIcon: { width: 38, height: 38, borderRadius: 14, backgroundColor: '#eff5e9', alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  mealIconText: { color: '#4e845f', fontSize: 17 },
  mealDetails: { flex: 1 },
  mealName: { color: '#283b30', fontSize: 13, fontWeight: '700' },
  mealMeta: { color: '#8b978f', fontSize: 11, marginTop: 4 },
  mealCalories: { color: '#284b38', fontSize: 14, fontWeight: '700' },
  kcalSmall: { color: '#8b978f', fontSize: 10, fontWeight: '400' },
  footerNote: { color: '#a0aaa2', textAlign: 'center', fontSize: 10, marginTop: 24 },
});
