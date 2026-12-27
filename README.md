# Doer OS

A futuristic, cosmic workspace combining **AI Chat**, **Open-Access Student Research**, **Zen Space**, **Media Orbit**, **Doer Live Voice / Brainstorm HUD**, and **Hand Gesture Navigation** — designed to run seamlessly on static Hosting with zero required API keys, while unlocking local **Ollama**, **Qwen3-TTS**, and **Shazam-style audio recognition** when connected to the local Node backend.

- **Firebase Hosting (Production):** https://doerweb.web.app
- **GitHub Pages Mirror:** https://priyanshuuonlyy.github.io/doer-os/

## Key Features

- **Unified Doer Voice + Skydive + Brainstorm HUD:** Arc-reactor holographic command overlay with 6 selectable voice personas (`Core`, `Atlas`, `Nova`, `Vega`, `Helios`, `Vivian`), **Qwen3-TTS** backend integration (`qwen3-tts-flash` via DashScope or custom Colab endpoint) with automatic persona-tuned browser voice fallback, and **Brainstorm Mode** (amber tactical theme + 3 starter prompts).
- **Media Orbit (`#/media`):** Spatial glassmorphic cockpit layered over the cosmic starfield with Keplerian Saturn ring animation, embedded track cover art inside Saturn's sphere, **7-band Dolby-Atmos-inspired WebAudio Spatial EQ** (for Synth/MP3 streams; not licensed Dolby Atmos), **Comet Streak progress bar**, and **YouTube IFrame Player API** playback with `videoEmbeddable=true` enforcement.
- **Auto-Minimizing Empty-Space Mini-Pill:** Leaving the `Media` tab hides the full bottom dock when paused and automatically minimizes it into a compact **`244×48px` Comet Mini-Pill** when playing — scanning visible DOM elements (`header`, `nav`, `form`, `input`, cards, Zen Space circle, composers) and smoothly gliding into open space.
- **Zen Space (`#/zen`):** Full-bleed eclipse sanctuary with an orbital ring of up to 6 clickable, counter-rotating internet images fetched live from **NASA Image Library**, **Wikipedia `pageimages`**, and **Wikimedia Commons** (with lightbox viewer).
- **Free Research & Knowledge Connectors:** Zero-key CORS-enabled access to **OpenAlex**, **Europe PMC**, **NASA Image Library**, **Wikipedia**, **Open Library**, and **DuckDuckGo**, plus optional local **Tavily**, **YouTube Data API v3**, **Ollama**, and **ShazamIO** song identification.
- **Static-Hosting Safe API Guard:** `src/services/apiAvailability.js` (`hasBackendApi()`) prevents bogus `/api/*` 404 or HTML-as-JSON parse errors on static Hosting (`doerweb.web.app` and GitHub Pages).
- **Security Hardened:** See [SECURITY.md](./SECURITY.md). Zero secrets, `.env` files, service accounts, runtime datasets, or personal emails are committed to this repository.

## Local Development

```bash
npm install
cp .env.example .env   # Fill only the optional keys you want to use locally
npm run dev            # Frontend dev server on http://127.0.0.1:5173
npm run api            # Optional local Express backend on http://127.0.0.1:4000
```

## Verification & Build

```bash
npm test       # Runs all 14 Node/security/physics/connector test suites
npm run build  # Builds production bundle into dist/
```

## Optional Local Backend Environment Variables

See [`.env.example`](./.env.example) for the full template:
- `OLLAMA_MODEL` — local LLM via Ollama (e.g., `doer-philosopher` / `qwen2.5:1.5b`)
- `DASHSCOPE_API_KEY` / `QWEN_API_KEY` / `QWEN_TTS_ENDPOINT` — neural Qwen3-TTS synthesis for `/api/voice/tts`
- `AUDD_API_TOKEN` — optional AudD audio fingerprinting (local Python `shazamio` works key-free)
- `GEMINI_API_KEY` — optional experimental humming fallback for `/api/media/identify`
- `YOUTUBE_API_KEY`, `TAVILY_API_KEY`, `NASA_API_KEY` — optional connector upgrades
