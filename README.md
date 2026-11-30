# Calorie Tracker

A mobile calorie journal built with Expo and React Native. Take a food photo or choose one from your gallery, get an AI calorie estimate, review or edit it, then add it to today's log.

## Run the app

```sh
npm install
npx expo start
```

The Android native project is included in `android/`. To build an installable standalone release APK with the Android SDK installed:

```sh
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a --max-workers=1
```

The APK is written to `android/app/build/outputs/apk/release/calorie-tracker-v1.0.6-release.apk`. APK filenames include the app version and build type.

Photo analysis needs a vision-capable API that supports OpenAI-compatible chat-completions requests.

## Connect your AI provider

Open **AI setup** in the app, select **Gemini** or **Groq**, and enter the corresponding provider API key. The app fills in that provider's compatible endpoint and an image-capable model automatically. You can also enter a food or packaged product name on the home screen and ask the configured AI to look up its calories.

Gemini uses `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions` with `gemini-3.8-flash`; if Gemini returns repeated 503 errors, the app automatically retries with `gemini-3.5-flash-lite`. Groq uses `https://api.groq.com/openai/v1/chat/completions` with `qwen/qwen3.8-27b`. Make sure to use a key from [Google AI Studio](https://aistudio.google.com/apikey) for Gemini or [Groq Console](https://console.groq.com/keys) for Groq. OpenAI and custom compatible endpoints are also supported.

The API key is stored using the device's secure storage. Photos or food descriptions are only sent to the configured endpoint when you request an analysis. Product-label values recalled by AI are not independently verified; confirm the flavor, country, and serving size on the package.

## Notes

Photo-based calorie estimates are approximate and are affected by portion size and ingredients. Review the estimate before saving it. The app stores the meal log locally on the device; it does not sync or back it up.
