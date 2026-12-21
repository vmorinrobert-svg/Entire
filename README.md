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

## Hugging Face Spaces Setup

1. Create a new Space on Hugging Face with **Docker** SDK (Public).
2. Upload or push this repository files to the Space.
3. Add `GEMINI_API_KEY` in **Settings → Variables and secrets → New secret**.
4. Once running, copy the Space direct URL (`https://<user>-<space>.hf.space`) and use `/embed.js` inside your service site.
