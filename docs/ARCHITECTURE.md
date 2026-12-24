# Talk 2 Me — Architecture

## Overview
**Talk 2 Me** is a voice-first, offline-capable personal operations app built with **React Native (Expo)** and **TypeScript**, designed for **Cursor-only** development. Users launch directly into a foreground voice conversation loop via OS shortcuts (`talk2me://listen`) rather than relying on always-on background wake-word daemons.

## Target Directory Layout
```text
talk-2-me/
├── .cursor/rules/project.mdc
├── docs/
│   ├── ARCHITECTURE.md
│   ├── SCHEMA.md
│   └── PHASES.md
├── app/
│   ├── _layout.tsx
│   ├── listen.tsx
│   ├── settings.tsx
│   └── (tabs)/
│       ├── _layout.tsx
│       ├── briefing.tsx
│       ├── routines.tsx
│       └── bills.tsx
└── src/
    ├── config/aiConfig.ts
    ├── types/models.ts
    ├── db/
    │   ├── client.ts
    │   ├── schema.ts
    │   └── repositories/
    ├── ai/
    │   ├── client.ts
    │   ├── tools.ts
    │   └── prompts.ts
    └── services/
        ├── security.ts
        ├── voiceLoop.ts
        ├── geofence.ts
        ├── notifications.ts
        ├── offlineQueue.ts
        └── calendars/
            ├── adapter.ts
            ├── device.ts
            ├── google.ts
            ├── outlook.ts
            ├── ics.ts
            └── slotFinder.ts
```

## Key Subsystems
1. **Security & Privacy (`src/services/security.ts`)**: No mandatory account signup in MVP. Optional biometric lock (`expo-local-authentication`) on cold launch; encrypted secret storage (`expo-secure-store`).
2. **Configurable Hybrid AI (`src/config/aiConfig.ts`, `src/ai/client.ts`)**: Supports `['byok']`, `['subscription']`, or `['byok', 'subscription']` via a single config flag, with 1-token key validation and offline/local fallback.
3. **Unified Calendar & Slot Finder (`src/services/calendars/`)**: Merges local `routines`, `expo-calendar` device calendars, Google Calendar OAuth, Outlook/Microsoft Graph OAuth, and read-only `.ics` feeds into a cached free/busy timeline with travel buffers.
4. **Voice Loop (`src/services/voiceLoop.ts`)**: Auto-starts STT on `talk2me://listen`, runs tool-calling AI turns, speaks via TTS (or switches to silent **Whisper Mode**), and auto-relistens until stopped.
5. **Receipts, FTS5 Search & Budget**: Normalized line items indexed in SQLite FTS5 for sub-second offline item-to-bill lookup, merchant return-window defaults, and zoomable receipt barcode view.
