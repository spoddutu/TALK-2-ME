import { useFonts } from 'expo-font';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { initDatabase } from '@/src/db/client';
import {
  authenticateWithBiometrics,
  describeBiometricAuthError,
  getBiometricLockEnabled,
  setBiometricLockEnabled,
} from '@/src/services/security';
import { isExpoGo } from '@/src/utils/runtime';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  anchor: '(tabs)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const colorScheme = useColorScheme() ?? 'light';
  const themeText = Colors[colorScheme].text;
  const themeBg = Colors[colorScheme].background;
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [lockChecked, setLockChecked] = useState(false);
  const [authInProgress, setAuthInProgress] = useState(false);
  const [lockMessage, setLockMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void initDatabase()
      .then(() => {
        if (!cancelled) {
          setDbReady(true);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setDbError(
            err instanceof Error ? err.message : 'Database init failed.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Read preference only — no biometric prompt (iOS needs a user tap). */
  useEffect(() => {
    if (!dbReady) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const enabled = await getBiometricLockEnabled();
      if (cancelled) {
        return;
      }
      if (!enabled) {
        setUnlocked(true);
      }
      setLockChecked(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [dbReady]);

  useEffect(() => {
    if (lockChecked && !unlocked && isExpoGo()) {
      setLockMessage(
        'Expo Go cannot show Face ID for Talk 2 Me. Tap Unlock to continue; biometric lock will be turned off.',
      );
    }
  }, [lockChecked, unlocked]);

  const performUnlock = useCallback(async () => {
    setAuthInProgress(true);
    setLockMessage(null);

    try {
      const auth = await authenticateWithBiometrics('Unlock Talk 2 Me', {
        resetPending: true,
      });
      if (
        !auth.success &&
        auth.error === ('missing_usage_description' as typeof auth.error) &&
        isExpoGo()
      ) {
        await setBiometricLockEnabled(false);
        setUnlocked(true);
        Alert.alert(
          'Biometric lock turned off',
          describeBiometricAuthError('missing_usage_description', auth.warning),
        );
        return;
      }

      setUnlocked(auth.success);
      if (!auth.success) {
        setLockMessage(
          auth.error
            ? describeBiometricAuthError(auth.error, auth.warning)
            : 'Unlock failed. Try again.',
        );
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unexpected unlock error.';
      setLockMessage(message);
    } finally {
      setAuthInProgress(false);
    }
  }, []);

  if (dbError) {
    return (
      <View style={[styles.gate, { backgroundColor: themeBg }]}>
        <Text style={[styles.gateTitle, { color: themeText }]}>Database error</Text>
        <Text style={[styles.gateMessage, { color: themeText }]}>{dbError}</Text>
      </View>
    );
  }

  if (!dbReady || !lockChecked) {
    return (
      <View style={[styles.gate, { backgroundColor: themeBg }]}>
        <ActivityIndicator size="large" />
        <Text style={[styles.gateMessage, { color: themeText }]}>
          Preparing Talk 2 Me…
        </Text>
      </View>
    );
  }

  if (!unlocked) {
    return (
      <View style={[styles.gate, { backgroundColor: themeBg }]}>
        <Text style={[styles.gateTitle, { color: themeText }]}>Locked</Text>
        <Text style={[styles.gateMessage, { color: themeText }]}>
          Tap Unlock to use Face ID or fingerprint.
        </Text>
        {lockMessage ? (
          <Text style={[styles.gateError, { color: themeText }]}>{lockMessage}</Text>
        ) : null}
        <Pressable
          style={[styles.unlockButton, authInProgress && styles.unlockButtonDisabled]}
          disabled={authInProgress}
          onPress={() => void performUnlock()}>
          {authInProgress ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.unlockButtonText}>Unlock with Face ID</Text>
          )}
        </Pressable>
      </View>
    );
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      </Stack>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  gate: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  gateTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  gateMessage: {
    fontSize: 15,
    textAlign: 'center',
    opacity: 0.8,
  },
  gateError: {
    fontSize: 14,
    textAlign: 'center',
    opacity: 0.9,
    paddingHorizontal: 8,
  },
  unlockButton: {
    marginTop: 8,
    backgroundColor: '#2f6feb',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    minWidth: 200,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockButtonDisabled: {
    opacity: 0.7,
  },
  unlockButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
});