/**
 * Web / SSR bundles must not import expo-sqlite's WASM worker (Metro fails to resolve
 * wa-sqlite.wasm on the router server render path). Mobile targets use client.native.ts.
 */
const WEB_MESSAGE =
  'SQLite runs on iOS and Android only in Phase 0. Open the app in Expo Go on a device or simulator.';

function unavailable(): Promise<never> {
  return Promise.reject(new Error(WEB_MESSAGE));
}

export async function initDatabase(): Promise<never> {
  return unavailable();
}

export async function getDatabase(): Promise<never> {
  return unavailable();
}

export async function closeDatabase(): Promise<void> {
  // no-op
}