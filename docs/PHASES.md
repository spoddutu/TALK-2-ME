# Talk 2 Me — Implementation Phases (Cursor)

## Phase 0: Foundation, Security & Hybrid AI Config
- Scaffold Expo TypeScript + Expo Router project, `app.json` permissions, and `talk2me://` scheme.
- Implement `src/config/aiConfig.ts`, `src/services/security.ts`, `src/db/schema.ts`, `src/db/client.ts`, and `src/ai/client.ts`.
- Build `app/settings.tsx` (BYOK/Subscription config UI, key validation, biometric toggle) and `app/_layout.tsx` lock gate.
- **Exit Criteria**: `npx tsc --noEmit` passes; DB + FTS5 initialize; biometric lock and BYOK validation work with zero hardcoded secrets.

## Phase 1: Routines, Unified Calendar Layer & Conflict Guard
- CRUD repositories for all 6 routine categories with soft-delete + 5-second undo.
- `expo-calendar` device adapter + `slotFinder.ts` free/busy merger with travel buffers.
- Conflict warning + open-slot picker during appointment creation; Morning Briefing screen & notification.
- **Exit Criteria**: Overlapping appointments flag conflicts and suggest open slots; briefing reflects merged schedule.

## Phase 2: Shortcut-to-Voice Launch & Live Booking Assistant
- Expo Development Build + `talk2me://listen` deep link + iOS Action Button / Siri Shortcuts & Android shortcuts.
- Continuous STT -> AI tool calling -> TTS loop with **Whisper Mode** and verbal delete confirmations.
- **Exit Criteria**: Shortcut launches hands-free slot check (`check_availability`) and booking (`book_appointment`).

## Phase 3: Direct Cloud Calendar Integrations
- OAuth adapters for Google Calendar and Microsoft Graph (Outlook) + `.ics` feed importer.
- Background delta sync into `external_events_cache` with per-calendar privacy toggles.
- **Exit Criteria**: External Google/Outlook events block conflicts in `slotFinder.ts`, including offline cache reads.

## Phase 4: Smart Shopping Cart & Geofencing
- `store_memory` auto-defaults repeated items to prior store/category unless overridden.
- `expo-location` store geofences with Whisper Mode notifications and voice check-offs.
- **Exit Criteria**: Store entry surfaces filtered list; voice check-offs update cart reliably.

## Phase 5: Receipt Vision, Item-to-Bill FTS5 Search & Budget Analyzer
- Multimodal receipt parsing into `receipts` + `receipt_items` + `receipt_search_fts`.
- Per-merchant return defaults, 3-day-prior reminders, `find_item_receipt` tool, and zoomable barcode modal.
- Budget vs. spend charts + single AI anomaly insight.
- **Exit Criteria**: Text and voice search retrieve item details and attached bill in < 1s.

## Phase 6: Share-Sheet Import, Wish Handoffs, Offline Queue & Polish
- Share-sheet flyer/screenshot import, WhatsApp/SMS wish deep-links, optional 8 PM wrap-up.
- `offline_queue` replay, Jest unit tests for `slotFinder.ts` / FTS5 / date math, and JSON/CSV export.
- **Exit Criteria**: Offline actions sync automatically; unit tests pass; export produces valid JSON/CSV.
