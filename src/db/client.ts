/**
 * TypeScript entry (Metro resolves client.native.ts / client.web.ts at bundle time).
 */
export {
  closeDatabase,
  getDatabase,
  initDatabase,
} from './client.native';