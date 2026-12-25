/**
 * SQLite DDL for Talk 2 Me — keep in sync with docs/SCHEMA.md
 */
export const DB_INIT_PRAGMAS = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
`;

export const DB_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS routines (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('Shopping','Event','Wish','Class','Doctor','Reminder')),
    start_time TEXT,
    end_time TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','deleted')),
    deleted_at TEXT,
    linked_receipt_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS store_memory (
    normalized_item_name TEXT PRIMARY KEY NOT NULL,
    default_store TEXT,
    default_category TEXT,
    last_used_at TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS merchant_policies (
    merchant_name TEXT PRIMARY KEY NOT NULL,
    default_return_days INTEGER NOT NULL DEFAULT 30,
    geofence_lat REAL,
    geofence_lng REAL,
    geofence_radius_m REAL DEFAULT 150
  );`,
  `CREATE TABLE IF NOT EXISTS receipts (
    id TEXT PRIMARY KEY NOT NULL,
    merchant TEXT,
    purchase_date TEXT,
    return_deadline TEXT,
    total REAL,
    currency TEXT,
    image_uri TEXT,
    raw_json TEXT,
    created_at TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS receipt_items (
    id TEXT PRIMARY KEY NOT NULL,
    receipt_id TEXT NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
    raw_name TEXT,
    clean_name TEXT,
    category TEXT,
    price REAL,
    quantity REAL
  );`,
  `CREATE VIRTUAL TABLE IF NOT EXISTS receipt_search_fts USING fts5(
    clean_name,
    raw_name,
    merchant,
    purchase_date,
    receipt_id UNINDEXED,
    item_id UNINDEXED
  );`,
  `CREATE TABLE IF NOT EXISTS calendar_connections (
    id TEXT PRIMARY KEY NOT NULL,
    provider TEXT NOT NULL CHECK (provider IN ('device','google','outlook','ics')),
    account_label TEXT,
    external_calendar_id TEXT,
    color TEXT,
    sync_enabled INTEGER NOT NULL DEFAULT 1,
    last_synced_at TEXT
  );`,
  `CREATE TABLE IF NOT EXISTS external_events_cache (
    id TEXT PRIMARY KEY NOT NULL,
    connection_id TEXT NOT NULL REFERENCES calendar_connections(id) ON DELETE CASCADE,
    external_event_id TEXT NOT NULL,
    title TEXT,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    is_all_day INTEGER NOT NULL DEFAULT 0,
    is_busy INTEGER NOT NULL DEFAULT 1
  );`,
  `CREATE TABLE IF NOT EXISTS offline_queue (
    id TEXT PRIMARY KEY NOT NULL,
    action_type TEXT NOT NULL CHECK (action_type IN ('voice_command','receipt_image','share_import')),
    payload TEXT NOT NULL,
    created_at TEXT NOT NULL,
    synced INTEGER NOT NULL DEFAULT 0
  );`,
  `CREATE INDEX IF NOT EXISTS idx_routines_cat_time_status ON routines(category, start_time, status);`,
  `CREATE INDEX IF NOT EXISTS idx_receipt_items_receipt_id ON receipt_items(receipt_id);`,
  `CREATE INDEX IF NOT EXISTS idx_external_events_window ON external_events_cache(start_time, end_time);`,
];