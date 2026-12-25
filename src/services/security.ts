import * as LocalAuthentication from 'expo-local-authentication';
import type { LocalAuthenticationError } from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { type AiMode, isAiModeAllowed } from '@/src/config/aiConfig';

export const SECURE_STORE_KEYS = {
  biometricLockEnabled: 'talk2me_biometric_lock_enabled',
  aiMode: 'talk2me_ai_mode',
  byokApiKey: 'talk2me_byok_api_key',
} as const;

const BIOMETRIC_ENABLED_VALUE = '1';

export type BiometricAuthResult = {
  success: boolean;
  error?: LocalAuthenticationError;
  warning?: string;
  usedDeviceFallback: boolean;
};

export async function getBiometricLockEnabled(): Promise<boolean> {
  const value = await SecureStore.getItemAsync(
    SECURE_STORE_KEYS.biometricLockEnabled,
  );
  return value === BIOMETRIC_ENABLED_VALUE;
}

export type BiometricCapability = {
  hasHardware: boolean;
  isEnrolled: boolean;
  canUse: boolean;
};

export async function getBiometricCapability(): Promise<BiometricCapability> {
  if (Platform.OS === 'web') {
    return { hasHardware: false, isEnrolled: false, canUse: false };
  }
  const [hasHardware, isEnrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  return {
    hasHardware,
    isEnrolled,
    canUse: hasHardware && isEnrolled,
  };
}

export async function setBiometricLockEnabled(enabled: boolean): Promise<void> {
  if (enabled) {
    const capability = await getBiometricCapability();
    if (!capability.canUse) {
      if (!capability.hasHardware) {
        throw new Error(
          'This device has no biometric hardware (Face ID / Touch ID / fingerprint).',
        );
      }
      throw new Error(
        'No biometrics are enrolled. On Simulator use Features → Face ID → Enrolled. On iPhone use Settings → Face ID & Passcode.',
      );
    }
    await SecureStore.setItemAsync(
      SECURE_STORE_KEYS.biometricLockEnabled,
      BIOMETRIC_ENABLED_VALUE,
    );
  } else {
    await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.biometricLockEnabled);
  }
}

export async function canUseBiometricLock(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  const capability = await getBiometricCapability();
  return capability.canUse;
}

const RETRY_WITH_PASSCODE_ERRORS: LocalAuthenticationError[] = [
  'not_available',
  'invalid_context',
  'unable_to_process',
  'unknown',
];

export function describeBiometricAuthError(
  error: LocalAuthenticationError | 'missing_usage_description',
  warning?: string,
): string {
  if (warning?.trim()) {
    return warning.trim();
  }
  if (error === 'missing_usage_description') {
    return (
      'Face ID is not available in Expo Go. Build a development client with ' +
      'npx expo run:ios (or EAS Build) so NSFaceIDUsageDescription from app.json applies.'
    );
  }
  switch (error) {
    case 'user_cancel':
      return 'Authentication was cancelled. Tap Unlock to try again.';
    case 'system_cancel':
      return 'Authentication was interrupted. Tap Unlock to try again.';
    case 'user_fallback':
      return 'Passcode was used instead of biometrics.';
    case 'not_available':
      return 'Biometrics are not available. Use a development build on a enrolled device, or try again.';
    case 'not_enrolled':
      return 'No biometrics enrolled on this device.';
    case 'lockout':
      return 'Too many failed attempts. Unlock your device and try again.';
    case 'invalid_context':
      return 'Could not show Face ID from this screen. Tap Unlock again.';
    case 'authentication_failed':
      return 'Biometric check failed. Try again.';
    default:
      return `Authentication failed (${error}). Tap Unlock to retry.`;
  }
}

async function clearPendingAuthentication(): Promise<void> {
  try {
    await LocalAuthentication.cancelAuthenticate();
  } catch {
    // No session to cancel.
  }
}

export async function authenticateWithBiometrics(
  promptMessage = 'Unlock Talk 2 Me',
  options?: { resetPending?: boolean },
): Promise<BiometricAuthResult> {
  if (Platform.OS === 'web') {
    return { success: true, usedDeviceFallback: false };
  }

  if (options?.resetPending) {
    await clearPendingAuthentication();
  }

  let usedDeviceFallback = false;
  let result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Cancel',
    disableDeviceFallback: true,
    fallbackLabel: '',
  });

  if (
    !result.success &&
    RETRY_WITH_PASSCODE_ERRORS.includes(result.error)
  ) {
    await clearPendingAuthentication();
    usedDeviceFallback = true;
    result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });
  }

  if (result.success) {
    return { success: true, usedDeviceFallback };
  }

  return {
    success: false,
    error: result.error,
    warning: result.warning,
    usedDeviceFallback,
  };
}

export async function getStoredAiMode(): Promise<AiMode | null> {
  const raw = await SecureStore.getItemAsync(SECURE_STORE_KEYS.aiMode);
  if (raw === 'byok' || raw === 'subscription') {
    return isAiModeAllowed(raw) ? raw : null;
  }
  return null;
}

export async function setStoredAiMode(mode: AiMode): Promise<void> {
  if (!isAiModeAllowed(mode)) {
    throw new Error(`AI mode "${mode}" is not enabled in this build.`);
  }
  await SecureStore.setItemAsync(SECURE_STORE_KEYS.aiMode, mode);
}

export async function getByokApiKey(): Promise<string | null> {
  return SecureStore.getItemAsync(SECURE_STORE_KEYS.byokApiKey);
}

export async function setByokApiKey(apiKey: string): Promise<void> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.byokApiKey);
    return;
  }
  await SecureStore.setItemAsync(SECURE_STORE_KEYS.byokApiKey, trimmed);
}

export async function clearByokApiKey(): Promise<void> {
  await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.byokApiKey);
}