# Talk 2 Me — SQLite & FTS5 Schema

Initialize with:
```sql
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
```

## Tables
- `routines`: `id` (PK), `title`, `category` (`Shopping`|`Event`|`Wish`|`Class`|`Doctor`|`Reminder`), `start_time`, `end_time`, `notes`, `status` (`active`|`completed`|`deleted`), `deleted_at`, `linked_receipt_id`, `created_at`, `updated_at`.
- `store_memory`: `normalized_item_name` (PK), `default_store`, `default_category`, `last_used_at`.
- `merchant_policies`: `merchant_name` (PK), `default_return_days` (default 30), `geofence_lat`, `geofence_lng`, `geofence_radius_m` (default 150).
- `receipts`: `id` (PK), `merchant`, `purchase_date`, `return_deadline`, `total`, `currency`, `image_uri`, `raw_json`, `created_at`.
- `receipt_items`: `id` (PK), `receipt_id` (FK -> `receipts.id` ON DELETE CASCADE), `raw_name`, `clean_name`, `category`, `price`, `quantity`.
- `receipt_search_fts`: Virtual FTS5 table indexing `clean_name`, `raw_name`, `merchant`, `purchase_date`, with `UNINDEXED receipt_id` and `UNINDEXED item_id`.
- `calendar_connections`: `id` (PK), `provider` (`device`|`google`|`outlook`|`ics`), `account_label`, `external_calendar_id`, `color`, `sync_enabled`, `last_synced_at`.
- `external_events_cache`: `id` (PK), `connection_id` (FK -> `calendar_connections.id` ON DELETE CASCADE), `external_event_id`, `title`, `start_time`, `end_time`, `is_all_day`, `is_busy`.
- `offline_queue`: `id` (PK), `action_type` (`voice_command`|`receipt_image`|`share_import`), `payload`, `created_at`, `synced`.

## Indexes
- `idx_routines_cat_time_status` on `routines(category, start_time, status)`
- `idx_receipt_items_receipt_id` on `receipt_items(receipt_id)`
- `idx_external_events_window` on `external_events_cache(start_time, end_time)`
