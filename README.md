---
title: Entire Creator
emoji: 🎙️
colorFrom: green
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# Entire Creator — Bangla Voice & Video Studio

Full-stack Bangla Voice & Animated Video Studio with plug-and-play React + Express modules, embed widget (`/embed.js`), and health endpoint (`/api/health`).

## Modular Integration (For Other Google AI Studio / React Projects)

- **Frontend Component**: `src/components/EntireCreatorStudio.tsx` (`<EntireCreatorStudio embedMode hideHeader hideFooter />`)
- **Backend API**: `server.ts` exports `registerEntireCreatorApi(app)`
- **Full AI Handoff Guide**: See [`AI_INTEGRATION_GUIDE.md`](./AI_INTEGRATION_GUIDE.md) for copy-paste mount instructions and module architecture.

## Running Locally / Production

1. `npm install`
2. Set `GEMINI_API_KEY` in environment variables.
3. Development: `npm run dev` (Express + Vite middleware on port `3000`)
4. Production: `npm run build` then `npm start` (`node server.ts`, Node `>=22.18.0`)
