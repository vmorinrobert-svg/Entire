# AI Integration Guide — Entire Creator Studio

This repository is structured as a **plug-and-play module** so another AI assistant or developer can embed the full **Entire Creator — Bangla Voice & Video Studio** inside any React + Express application, admin panel, or category page without rewriting core logic.

---

## 1. Quick Integration (3 Steps)

### Step A — Mount the Frontend Component
Import `EntireCreatorStudio` anywhere in your React app (a route, tab, category page, or admin panel):

```tsx
import { EntireCreatorStudio } from './components/EntireCreatorStudio';

// Full standalone page:
export function StudioPage() {
  return <EntireCreatorStudio />;
}

// Embedded inside an existing page / category / admin panel (hides duplicate navbar/footer):
export function EmbeddedCategoryPanel() {
  return <EntireCreatorStudio embedMode hideHeader hideFooter />;
}
```

**Available Props (`EntireCreatorStudioProps`)**:
- `embedMode?: boolean` — Tighter vertical padding and optional iframe resize `postMessage` (`?embed=1` fallback).
- `hideHeader?: boolean` — Hides the studio top navigation bar (`?hideHeader=1` fallback).
- `hideFooter?: boolean` — Hides the studio footer (`?hideFooter=1` fallback).
- `className?: string` — Extra classes for the outer wrapper.

> Make sure your app's CSS imports Tailwind v4 and the studio styles from `src/index.css` (`@import "tailwindcss";` plus `.studio-card`, `.studio-input`, `.btn-studio-*`, `.audio-bar`).

---

### Step B — Mount the Backend API Routes
`server.ts` exports `registerEntireCreatorApi(app)` cleanly separated from `createServer()`.

If you merge this repo into an existing Express server, copy the dependencies and call:

```ts
import express from 'express';
import { registerEntireCreatorApi } from './server';

const app = express();
registerEntireCreatorApi(app);
```

This single call registers:
- `GET /api/health` — Keep-awake & health check (`{ ok: true, ... }`)
- `GET /embed.js` — Drop-in auto-resizing iframe embed script for external websites
- `POST /api/tts`, `POST /api/tts-gemini` — Bangla TTS + multi-speaker voiceover generation
- `POST /api/voice-clone` — Reference voice profile analysis
- `POST /api/story/generate`, `POST /api/story/special-generate` — Bangla scripts, viral hooks, dramas, 3-post series
- `POST /api/scene-illustration` — AI scene illustrations
- `POST /api/upload-chunk` — Resumable 4MB chunked video uploads up to 220MB
- `POST /api/facebook/connect`, `POST /api/facebook/publish` — Facebook Page token connection & long-video/Reels publishing
- `POST /api/multi-publish` — Facebook + YouTube Shorts + TikTok publishing

---

### Step C — Environment Variables & Build Config
1. Set `GEMINI_API_KEY` in the target environment variables (needed for server-side Gemini TTS & script generation).
2. Keep `"start": "node server.ts"` (Node `>=22.18.0`, native TypeScript stripping) and the Vite `copy-unbundled-src-assets` plugin from `vite.config.ts` if copying assets from `src/assets`.
3. Required runtime packages: `express`, `@google/genai`, `lucide-react`, `react`, `react-dom` (plus `@tailwindcss/vite`, `tailwindcss`, `@vitejs/plugin-react`, `tsx`, `vite` for build/dev).

---

## 2. Architecture Map (Do Not Break Core Engines)

When wrapping or adding new pages, themes, auth gates, or categories around `<EntireCreatorStudio />`, **preserve these tested modules untouched**:

- `src/components/EntireCreatorStudio.tsx` — Main UI container & Voice Maker studio
- `src/components/VideoMakerSection.tsx` — Step 2 animated Bangla story video & Facebook Page publisher
- `src/components/ExtraCreatorSuite.tsx` — 9-card Creator Suite (Viral, Product Ad, Drama, Debate, 3-Post Series, Thumbnail & Multi-Platform Publisher)
- `src/utils/ttsEngine.ts` — AudioContext playback queue, Cloud TTS / Gemini TTS switching, MP3/WAV export
- `src/utils/videoMakerEngine.ts` — Canvas + AudioContext recording timeline (`AudioContext.currentTime` synced + `WakeLock`)
- `src/utils/specialVideoEngine.ts` — Multi-speaker cartoon/drama canvas renderer & multi-platform uploader
- `src/utils/webmDurationFix.ts` — EBML `Duration` header injector so WebM videos report full length to galleries & social uploaders
- `src/utils/facebookPublisher.ts` — Chunked upload with retry & Facebook Page token helpers
- `server.ts` — `registerEntireCreatorApi(app)` (includes >8MB Meta resumable video upload + automatic >88s standard Page Video routing so long Reels/videos never truncate)
