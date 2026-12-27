# Doerverse Website Specification

Last updated: 2026-04-14  
Project root: `C:\Users\PRIYANSHU DESHLAN\OneDrive\Desktop\doer_app\DOER_OS`  
Live URL: `https://doerweb.web.app`

## 1. Product Identity

- Product name: **Doerverse**
- Product type: AI dashboard / operating-system-style web workspace
- Core positioning: a cinematic, research-first, action-ready assistant workspace that combines chat, research, voice, apps, media, pages, and legal/ownership information in one responsive interface
- Brand tone: futuristic, premium, calm, intelligent, cinematic, trustworthy
- Visual direction: AMOLED-dark glassmorphism with orbital navigation, layered panels, motion depth, and responsive interaction

Suggested short tagline:

> Doerverse is a cinematic AI workspace for research, decision-making, and action.

Suggested longer tagline:

> Doerverse turns chat, research, voice, apps, media, and saved web surfaces into one intelligent, premium dashboard.

## 2. Current Live Navigation

Primary pages currently present in the product:

1. `Chat`
2. `Home`
3. `Voice`
4. `Run`
5. `Apps`
6. `Research`
7. `Media`
8. `Pages`
9. `Legal`

Important navigation behavior:

- `Chat` is the primary/default working lane.
- Tabs are styled as orbital/planet-like nav items.
- Tabs are horizontally scrollable on small screens instead of overlapping.
- There is also a secondary orbit strip for page switching.
- The `Media` page now opens as its own dedicated tab and no longer overlaps the `Chat` page.

## 3. Core Product Features

### A. Chat / AI Workspace

- Main assistant name: **Doer**
- Chat is the central workspace of the product.
- Chat supports:
  - conversational prompts
  - search-like prompts
  - brainstorming prompts
  - task/action prompts
- The assistant can return:
  - answer text
  - insights
  - follow-up suggestions
  - result cards
  - action plans
- Result board is integrated into the workspace.
- Task plans can be:
  - approved
  - edited
  - cancelled

### B. Research Engine

- Dedicated `Research` page
- Source-aware search flow
- Federated search support in backend
- Source connector system for public APIs / RSS / sites
- Built-in source categories include:
  - connected sources
  - Google News
  - Reddit
  - Wikipedia
  - Open-Meteo
  - X / Twitter placeholder
- Research page includes:
  - source console
  - source search
  - connected source list
  - result cards
  - visual research halo

### C. Voice

- Dedicated `Voice` page
- Voice search button
- Live Doer voice mode
- Browser speech recognition support
- Browser speech synthesis support
- Language-aware voice lane
- Current voice language options:
  - English (India)
  - Hindi
  - auto-detect
- Voice UI includes:
  - listening state
  - interim transcript
  - speaking state
  - audio level reactivity
  - voice mode cards

### D. Run / Task Execution

- Dedicated `Run` page
- Designed for approval-based actions
- Task plans appear separately from casual chat
- Execution payloads and steps are visible before approval
- Intended for higher-trust workflows

### E. Apps / Connected Service Layer

Currently represented service surfaces:

1. Instagram
2. WhatsApp
3. Facebook
4. Notion
5. Gmail
6. ChatGPT
7. Pulse Web / Browser

Behavior:

- Services are represented as dashboard surfaces and launch handoffs.
- Official web surfaces are used where full embedding/login is not realistic.
- The dashboard stores notes, drafts, and handoff context even when real auth happens on the official service website.

### F. Pages / Mini Browser Deck

- Dedicated `Pages` page
- Supports pinned web surfaces / mini web slots
- Designed for keeping important web pages visible without leaving the dashboard
- Current default examples:
  - Wikipedia
  - Hacker News
  - BBC News
- Embeddability is inspected before rendering

### G. Media

- Dedicated `Media` page
- YouTube/YouTube Music orbit widget
- Search flow for media queries
- Preset media slots
- Playback controls
- Volume controls
- External fallback links
- On non-media pages, Media is now represented as a small launcher instead of a large overlapping floating player

### H. Legal / Ownership

- Dedicated `Legal` page
- Read-only ownership display
- Product ownership and rights notice
- Owner profile fields and proof reference support

## 4. AI System and Modes

The project has a provider-adapter-based AI architecture.

### Current AI modes

1. `chat`
2. `research`
3. `brainstorm`

### Structured contract

The app is built around a structured response format:

```json
{
  "contractVersion": "doer.chat.v1",
  "mode": "chat | research | brainstorm",
  "provider": "github | gemini | openai | fallback | offline",
  "answer": "string",
  "result": "string",
  "insights": ["string"],
  "followUps": ["string"],
  "confidence": 0.0,
  "sources": []
}
```

### Backend provider priority

- `research`: Gemini -> GitHub Models -> OpenAI
- `brainstorm`: GitHub Models -> Gemini -> OpenAI
- `chat`: GitHub Models -> Gemini -> OpenAI

### Current backend AI capability

- GitHub Models provider is configured in backend code.
- GitHub model default: `openai/gpt-4o-mini`
- Gemini backend provider exists in code.
- OpenAI fallback provider exists in code.

### Important live status note

The hosted frontend currently has:

- Firebase enabled
- YouTube client search fallback enabled
- backend AI code ready

But the hosted frontend is **not currently pointed at a live deployed backend API** because:

- `VITE_API_BASE_URL` is present but blank in local env
- backend deployment still needs live hosting/wiring

That means:

- the **AI architecture is built**
- but the **server-side AI path is not fully live on production yet**

## 5. Authentication and Login

### Current login method

- Primary login method: **Google login via Firebase Authentication**
- Auth component: Google popup sign-in
- Session behavior: restore session on refresh
- Login state supports:
  - loading
  - authenticating
  - authenticated
  - signed out
  - error

### Login UI behavior

- Compact Google auth chip available in the shell
- Full sign-in state for authenticated user
- Profile avatar / initials
- Sign out support

### Firebase auth status

The following frontend Firebase values are present and non-empty in local configuration:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

This indicates the Firebase web auth setup is configured.

### Login page builder requirements

Your login-page maker should reflect these exact product truths:

#### Product shown on login

- Product name: `Doerverse`
- Product subtitle: `Secure AI workspace for chat, research, voice, and action`

#### Primary CTA

- `Continue with Google`

#### Supporting trust copy

- `Secure Google sign-in via Firebase`
- `Your Doer session restores on refresh`
- `Chat, research, voice, media, and saved workspaces stay inside one dashboard`

#### Visual direction for login page

- dark premium background
- glassmorphism card
- cinematic subtle motion
- clean Google CTA
- no clutter
- responsive mobile-first layout

#### Recommended login page sections

1. brand header
2. short value proposition
3. secure Google login CTA
4. 3 key feature highlights
5. trust/security note

#### 3 highlight cards for login page

1. `Chat + Research`
   - Ask, verify, and act in one place.
2. `Voice + Media`
   - Use live voice and media controls without leaving the workspace.
3. `Apps + Pages`
   - Keep service handoffs and saved web surfaces in view.

## 6. Visual / UI / UX Direction

### Design system summary

- AMOLED-dark palette
- layered glass panels
- cinematic motion
- orbital/planet-based navigation
- premium dashboard feel
- strong depth and contrast
- desktop + mobile responsive

### Motion and interaction features

- Framer Motion-driven transitions
- animated orbit/page tab strip
- spring-style micro interactions
- hyper focus mode
- live AI styling toggle
- DNA ribbon background
- Canvas halo on research
- animated widget and panel entrances

### Focus features

- `Hyper Focus` toggle exists
- non-essential areas can visually calm down
- intended to reduce noise while keeping the main lane visible

### Adaptive styling

- `Live AI Styling` toggle exists
- UI intent can adjust hero copy and visual emphasis based on search/query context

## 7. Responsive / Device Requirements

This is important for your login-page builder and any future designer.

Current product requirements:

- no tab overlap on mobile
- no text compression inside tabs
- horizontal scroll for crowded tab rails
- mobile-first visibility for nav labels
- no floating media panel covering chat
- dedicated Media tab should stay separate
- cards and controls should stack on smaller screens
- desktop and Windows layouts must stay readable at narrower widths

Recent responsive fixes already made:

- media overlap with chat removed
- media floating panel converted into compact launcher
- tab rails scroll instead of collapsing
- page side stack and media layout improved on smaller screens

## 8. Data / Dashboard Features

The app includes a seeded intelligent dashboard layer with:

- assistant command stack
- services panel
- widgets panel
- news/discovery signals
- personalization layer
- dynamic event widgets
- loading profile and immersive boot state

Examples of system concepts present:

- result cards
- signal ribbons
- widget deck
- mini windows
- service dock
- task plans
- notification summary
- vault entries

## 9. Research + Source Features

Current research-oriented capabilities include:

- connected source registry
- source sync
- source attach/connect
- federated search
- result cards with trusted-output style
- research-first page
- weather support through Open-Meteo
- Google News / Reddit / Wikipedia references

## 10. Media Features

Current media-related capabilities:

- YouTube search
- YouTube Music style usage
- preset media slots
- player controls
- search status and result cards
- external fallback link opening

Local config confirms:

- `VITE_YOUTUBE_API_KEY` is present and non-empty

So the client-side YouTube fallback path is enabled.

## 11. Backend Route Map

Current backend route groups include:

- `/api/health`
- `/api/assistant`
- `/api/dashboard`
- `/api/auth`
- `/api/connectors`
- `/api/media`
- `/api/news`
- `/api/search`
- `/api/session`
- `/api/web-widgets`
- `/api/youtube`

There is also a `/api/v2/...` module structure for newer controllers.

## 12. What Is Enabled Right Now

### Enabled now

- Firebase web auth config
- Google popup login UI
- full page/tab structure
- responsive tab rails
- Hyper Focus toggle
- Live AI Styling toggle
- voice page UI
- media page UI
- YouTube client-side fallback search
- legal/ownership page
- widgets/services/pages surfaces
- backend GitHub Models provider code
- backend provider adapter

### Code-ready but not fully live on hosted production

- server-hosted AI orchestration through `/api/assistant/chat`
- production backend routing from frontend
- backend Gemini live provider use, because local env check shows `GEMINI_API_KEY` is not set

### Important config status

- `VITE_API_BASE_URL`: present but blank
- `VITE_GEMINI_API_KEY`: not present in local env
- `GITHUB_TOKEN`: present in backend env
- `GITHUB_MODEL`: present in backend env

## 13. Clean Handoff Summary for Builder

If you want to give only one short brief to a login-page builder, use this:

> Build a premium dark glassmorphism login page for **Doerverse**, an AI dashboard workspace. The product combines **Chat, Research, Voice, Media, Apps, Pages, and Legal** into one cinematic responsive interface. The login method is **Google sign-in via Firebase popup auth**. The page should feel futuristic, trustworthy, and minimal, with one strong CTA: **Continue with Google**. It must work beautifully on desktop and mobile, avoid clutter, and communicate that Doerverse is a secure AI workspace for research, action, and intelligent multitasking.

