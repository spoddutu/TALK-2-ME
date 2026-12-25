import Constants from 'expo-constants';

/**
 * True only for the Expo Go host app (`appOwnership === 'expo'`).
 * Custom dev builds from `expo run:ios` are NOT Expo Go even when `executionEnvironment` is `storeClient`.
 */
export function isExpoGo(): boolean {
  return Constants.appOwnership === 'expo';
}