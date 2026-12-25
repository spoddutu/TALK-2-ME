import { useCallback, useEffect, useState } from 'react';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { validateByokApiKey } from '@/src/ai/client';
import { AI_CONFIG, type AiMode } from '@/src/config/aiConfig';
import {
  type BiometricCapability,
  clearByokApiKey,
  getBiometricCapability,
  getBiometricLockEnabled,
  getByokApiKey,
  getStoredAiMode,
  setBiometricLockEnabled,
  setByokApiKey,
  setStoredAiMode,
} from '@/src/services/security';
import { isExpoGo } from '@/src/utils/runtime';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme() ?? 'light';
  const themeText = Colors[colorScheme].text;
  const themeBg = Colors[colorScheme].background;
  const sectionSurface = colorScheme === 'dark' ? '#1c1c1e' : '#f2f2f7';

  const [loading, setLoading] = useState(true);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricCapability, setBiometricCapability] =
    useState<BiometricCapability | null>(null);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [aiMode, setAiMode] = useState<AiMode | null>(null);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validationMessage, setValidationMessage] = useState<string | null>(
    null,
  );

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [capability, bioOn, mode, storedKey] = await Promise.all([
        getBiometricCapability(),
        getBiometricLockEnabled(),
        getStoredAiMode(),
        getByokApiKey(),
      ]);
      const expoGo = isExpoGo();
      setBiometricCapability(capability);
      setBiometricAvailable(capability.canUse && !expoGo);
      setBiometricEnabled(bioOn);
      setAiMode(mode);
      setHasStoredKey(Boolean(storedKey?.trim()));
      setApiKeyDraft('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  useFocusEffect(
    useCallback(() => {
      void loadSettings();
    }, [loadSettings]),
  );

  const onToggleBiometric = async (value: boolean) => {
    try {
      await setBiometricLockEnabled(value);
      setBiometricEnabled(value);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not update biometric lock.';
      Alert.alert('Biometric lock', message);
    }
  };

  const onSelectMode = async (mode: AiMode) => {
    try {
      await setStoredAiMode(mode);
      setAiMode(mode);
      setValidationMessage(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'store mode failed';
      Alert.alert('Could not save AI mode', message);
    }
  };

  const onSavePress = () => {
    if (!apiKeyDraft.trim()) {
      setValidationMessage('Enter an API key before validating and saving.');
      Alert.alert(
        'API key required',
        'Paste your OpenAI-compatible API key in the field above, then tap Validate & save.',
      );
      return;
    }
    void onValidateAndSaveKey();
  };

  const onValidateAndSaveKey = async () => {
    setValidating(true);
    setValidationMessage(null);
    try {
      const result = await validateByokApiKey(apiKeyDraft);
      if (!result.valid) {
        setValidationMessage(result.error ?? 'Invalid API key.');
        return;
      }
      await setByokApiKey(apiKeyDraft);
      setHasStoredKey(true);
      setApiKeyDraft('');
      setValidationMessage('API key validated and saved securely.');
      await setStoredAiMode('byok');
      setAiMode('byok');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Save failed';
      setValidationMessage(message);
    } finally {
      setValidating(false);
    }
  };

  const onClearKey = async () => {
    await clearByokApiKey();
    setHasStoredKey(false);
    setApiKeyDraft('');
    setValidationMessage('API key removed.');
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <Stack.Screen options={{ title: 'Settings' }} />
        <ActivityIndicator />
      </View>
    );
  }

  const placeholderColor = colorScheme === 'dark' ? '#9ba1a6' : '#687076';

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Settings',
          contentStyle: { backgroundColor: themeBg },
        }}
      />
      <ScrollView
        style={[styles.scroll, { backgroundColor: themeBg }]}
        contentContainerStyle={[
          styles.container,
          { paddingBottom: Math.max(insets.bottom, 32) },
        ]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled">
        <View style={[styles.sectionCard, { backgroundColor: sectionSurface }]}>
          <Text style={[styles.sectionTitle, styles.sectionTitleFirst, { color: themeText }]}>
            Security
          </Text>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={[styles.label, { color: themeText }]}>Biometric lock</Text>
              <Text style={[styles.hint, { color: themeText }]}>
                {biometricAvailable
                  ? 'Require Face ID / fingerprint when you open the app.'
                  : Platform.OS === 'web'
                    ? 'Use Expo Go on iPhone or Android — not available in the browser.'
                    : isExpoGo()
                      ? 'Requires a development build (npx expo run:ios). Expo Go cannot use this app’s Face ID permission.'
                      : biometricCapability && !biometricCapability.isEnrolled
                        ? Platform.OS === 'ios'
                          ? 'Enroll Face ID first: Simulator menu Features → Face ID → Enrolled (then tap Refresh below). On a device: Settings → Face ID & Passcode.'
                          : 'Enroll a fingerprint in Android Settings, then tap Refresh below.'
                        : biometricCapability && !biometricCapability.hasHardware
                          ? 'No biometric hardware detected on this device.'
                          : 'Checking biometrics… tap Refresh if the switch stays off.'}
              </Text>
              {!biometricAvailable && Platform.OS !== 'web' && !isExpoGo() ? (
                <Pressable
                  style={styles.refreshLink}
                  onPress={() => void loadSettings()}>
                  <Text style={[styles.refreshLinkText, { color: themeText }]}>
                    Refresh biometric status
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <Switch
              value={biometricEnabled}
              onValueChange={(v) => void onToggleBiometric(v)}
              disabled={!biometricAvailable}
            />
          </View>
        </View>

      <Text style={[styles.sectionTitle, { color: themeText }]}>AI provider</Text>
      <Text style={[styles.hint, { color: themeText }]}>
        Keys are stored only in the device secure store — never in source or
        public env vars.
      </Text>

      <View style={styles.modeRow}>
        {AI_CONFIG.allowedModes.map((mode) => {
          const selected = aiMode === mode;
          return (
            <Pressable
              key={mode}
              style={[
                styles.modeChip,
                { borderColor: colorScheme === 'dark' ? '#9ba1a6' : '#687076' },
                selected && styles.modeChipSelected,
              ]}
              onPress={() => void onSelectMode(mode)}>
              <Text
                style={[
                  styles.modeChipText,
                  { color: selected ? '#fff' : themeText },
                  selected && styles.modeChipTextSelected,
                ]}>
                {mode === 'byok' ? 'Bring your own key' : 'Subscription'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {aiMode === 'byok' && AI_CONFIG.allowedModes.includes('byok') && (
        <View style={styles.byokBlock}>
          <Text style={[styles.label, { color: themeText }]}>
            OpenAI-compatible API key
          </Text>
          {hasStoredKey ? (
            <Text style={[styles.hint, { color: themeText }]}>
              A key is saved. Enter a new value to replace it.
            </Text>
          ) : null}
          <TextInput
            style={[
              styles.input,
              {
                color: themeText,
                borderColor: colorScheme === 'dark' ? '#3a3a3c' : '#ccc',
                backgroundColor: colorScheme === 'dark' ? '#1c1c1e' : '#fff',
              },
            ]}
            value={apiKeyDraft}
            onChangeText={setApiKeyDraft}
            placeholder="sk-…"
            placeholderTextColor={placeholderColor}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            textContentType="password"
          />
          <View style={styles.buttonRow}>
            <Pressable
              style={[styles.button, validating && styles.buttonDisabled]}
              disabled={validating}
              onPress={onSavePress}>
              {validating ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>Validate & save</Text>
              )}
            </Pressable>
            {hasStoredKey ? (
              <Pressable style={styles.secondaryButton} onPress={() => void onClearKey()}>
                <Text style={styles.secondaryButtonText}>Remove key</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}

      {aiMode === 'subscription' &&
        AI_CONFIG.allowedModes.includes('subscription') && (
          <Text style={[styles.hint, { color: themeText }]}>
            Subscription is saved when you select it above. It uses{' '}
            {AI_CONFIG.subscriptionProxyUrl
              ? 'the configured proxy endpoint (not wired yet).'
              : __DEV__
                ? 'EXPO_PUBLIC_GEMINI_API_KEY in .env.local for local dev.'
                : 'EXPO_PUBLIC_AI_SUBSCRIPTION_PROXY_URL when set at build time.'}
          </Text>
        )}

      {validationMessage ? (
        <Text style={[styles.validationMessage, { color: themeText }]}>
          {validationMessage}
        </Text>
      ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  container: {
    padding: 20,
    gap: 16,
  },
  sectionCard: {
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 8,
  },
  sectionTitleFirst: {
    marginTop: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flex: {
    flex: 1,
  },
  label: {
    fontSize: 16,
    fontWeight: '500',
  },
  hint: {
    fontSize: 13,
    opacity: 0.7,
    marginTop: 4,
  },
  refreshLink: {
    marginTop: 8,
    alignSelf: 'flex-start',
  },
  refreshLinkText: {
    fontSize: 14,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#888',
  },
  modeChipSelected: {
    backgroundColor: '#2f6feb',
    borderColor: '#2f6feb',
  },
  modeChipText: {
    fontSize: 14,
  },
  modeChipTextSelected: {
    fontWeight: '600',
  },
  byokBlock: {
    gap: 8,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 16,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  button: {
    backgroundColor: '#2f6feb',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    minWidth: 140,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
  },
  secondaryButton: {
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  secondaryButtonText: {
    color: '#c62828',
    fontWeight: '500',
  },
  validationMessage: {
    marginTop: 8,
    fontSize: 14,
  },
});