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

Full-stack Bangla Voice & Animated Video Studio with embed widget (`/embed.js`) and keep-awake health endpoint (`/api/health`).

## Render Deploy (Recommended)

1. Push this project to GitHub (`render.yaml` is already included).
2. On **Render.com**, click **New + → Web Service** (or **Blueprint**) and select your repository.
3. Build Command: `npm install --include=dev && npm run build` | Start Command: `npm start`
4. Add `GEMINI_API_KEY` in Environment Variables and deploy.
5. Set a free **UptimeRobot** monitor on `https://<your-app>.onrender.com/api/health` to keep it awake 24/7.
