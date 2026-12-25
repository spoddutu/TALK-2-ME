import * as SQLite from 'expo-sqlite';

import { DB_INIT_PRAGMAS, DB_SCHEMA_STATEMENTS } from '@/src/db/schema';

const DATABASE_NAME = 'talk2me.db';

let database: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (database) {
    return database;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
    await db.execAsync(DB_INIT_PRAGMAS);
    for (const statement of DB_SCHEMA_STATEMENTS) {
      await db.execAsync(statement);
    }
    database = db;
    return db;
  })();

  return initPromise;
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  return initDatabase();
}

/** For tests or destructive reset in later phases. */
export async function closeDatabase(): Promise<void> {
  if (database) {
    await database.closeAsync();
  }
  database = null;
  initPromise = null;
}