# AI Dashboard Platform Blueprint

## Product intent

Build a cinematic personal control center for the internet.

The platform behaves like a living operating layer rather than a normal website:

- an AI workspace sits at the center of the experience
- connected services open as internal panels instead of new tabs
- news, trends, and user behavior continuously reshape the widget layout
- motion and WebGL effects make the interface feel active, experimental, and slightly futuristic

## Core experience pillars

### 1. Transparent dashboard shell

- dark Samsung-inspired glass surfaces
- rounded, floating cards with soft blur and layered borders
- dynamic depth through parallax, ambient glow, and motion
- dock, widgets, and assistant panels all feel like one continuous surface

### 2. AI-first operating model

- the assistant is always present in the center workspace
- user commands can open apps, summarize activity, reorganize widgets, and launch temporary panels
- user behavior affects dashboard priority, content, and suggestions

### 3. Event-reactive intelligence

- global news and trend signals feed the discovery panel
- event relevance is matched against user interests and recent activity
- major events can create temporary widgets automatically

### 4. Experimental motion language

- immersive loader with a WebGL rocket
- subtle hover expansion on dock icons
- spring-based widget expansion
- dissolve, blur, and particle transitions

## Production architecture

### Top-level system

```text
Client (Next.js App Router)
  -> Edge middleware for auth/session routing
  -> Dashboard UI + WebGL + widget runtime
  -> Assistant command surface

API (Express)
  -> Auth/session gateway
  -> Dashboard composition service
  -> Widget orchestration service
  -> News/trend ingestion service
  -> Behavior analysis + personalization service
  -> Assistant execution service

Data + compute
  -> PostgreSQL for users, sessions, widget layouts, service connections
  -> Redis for cache, queue state, live widget refresh, rate limits
  -> Object storage for snapshots, media, voice artifacts
  -> LLM provider + embedding model for assistant + behavior summaries
```

## Monorepo folder structure

```text
doer_app/
  docs/
    AI_DASHBOARD_BLUEPRINT.md
  frontend/
    app/
      (dashboard)/
        page.tsx
      layout.tsx
      globals.css
    components/
      ai/
        WorkspaceCore.tsx
        AssistantInput.tsx
        ResultsStream.tsx
      dock/
        FloatingDock.tsx
        DockIcon.tsx
      layout/
        DashboardStage.tsx
        NewsPanel.tsx
        TopChrome.tsx
      widgets/
        WidgetGrid.tsx
        WidgetHost.tsx
        widget-registry.tsx
      webgl/
        RocketScene.tsx
        BackgroundField.tsx
    lib/
      ai/
        personalization-engine.ts
        prompt-router.ts
      motion/
        loading-profiles.ts
        motion-tokens.ts
      services/
        dashboard-client.ts
        widget-client.ts
    store/
      dashboard-store.ts
    types/
      dashboard.ts
    package.json
    next.config.mjs
    tailwind.config.ts
  backend/
    src/
      app.js
      server.js
      config/
        env.js
      middleware/
        authSession.js
      modules/
        dashboard/
          dashboard.controller.js
          dashboard.service.js
        widgets/
          widget.controller.js
          widget-orchestrator.service.js
        news/
          news.controller.js
          trend-ingestion.service.js
        ai/
          assistant.controller.js
          behavior-engine.service.js
          layout-recommender.service.js
        session/
          session.controller.js
          session-vault.service.js
      queues/
        newsRefresh.queue.js
      workers/
        newsRefresh.worker.js
  shared/
    contracts/
      dashboard-contract.ts
```

## Component hierarchy

```text
RootLayout
  DashboardPage
    DashboardStage
      TopChrome
      NewsPanel
      WorkspaceCore
        AssistantInput
        ResultsStream
        CommandExecutionRail
      FloatingDock
        DockIcon*
      WidgetGrid
        WidgetHost*
      ExpandedPanelLayer
        ServiceAppPanel
        WidgetExpansionPanel
      RocketScene
      BackgroundField
```

## Dashboard layout

### Center: AI workspace

Purpose:

- primary command surface
- voice/text interaction
- result streaming
- action confirmation

Sub-areas:

- assistant header with status and active intent
- chat/result timeline
- voice and text composer
- action rail for "open app", "summarize", "pin widget", "run task"

### Left: news and discovery

Purpose:

- show global events and trend intelligence
- display temporary AI-created event widgets

Behavior:

- highest-priority event is featured at the top
- AI highlights appear when news matches user interest clusters
- cards can be promoted into main widgets

### Right: floating sidebar dock

Purpose:

- instant access to apps and tools
- compact by default, richer on hover/focus

Behavior:

- icon-only resting state
- label and preview badge appear on hover
- selecting an item opens its panel inside the dashboard canvas

### Bottom / secondary region: widget grid

Purpose:

- modular live surface for tools, social panels, media, tasks, and notes

Behavior:

- widgets are draggable and resizable
- widgets can expand into full interaction panels
- AI can recommend new widgets or hide low-value ones

## Widget framework

### Widget contract

Each widget follows a single registry contract:

- `id`
- `type`
- `title`
- `priority`
- `layout`
- `dataSource`
- `refreshPolicy`
- `expandBehavior`
- `temporary`

### Widget lifecycle

1. Dashboard bootstrap fetches widget descriptors.
2. Widget registry maps descriptors to renderers.
3. Widgets hydrate with cached data first.
4. Fresh data streams in from API or Redis-backed channels.
5. AI orchestration can reprioritize, collapse, pin, or temporarily create widgets.

### Widget categories

- communication widgets: Instagram, WhatsApp, mail, DMs
- media widgets: music, video, podcasts
- utility widgets: files, notes, calendar, timers
- intelligence widgets: trends, search memory, behavior hints, recommendations
- event widgets: temporary cards for launches, sports, news, or breaking topics

## Animation engine structure

### Motion layers

#### Layer 1: ambient motion

- background field drift
- subtle glass parallax
- slow glow breathing

#### Layer 2: interaction motion

- dock hover expansion
- widget hover lift
- panel spring expansion
- conversational result reveal

#### Layer 3: cinematic motion

- rocket loader
- particle dissolve
- event card entrance bursts

### Rocket loading logic

- short load: fast diagonal streak with quick dissolve
- medium load: visible cross-screen flight with flame modulation
- long load: staged launch with exhaust buildup, engine pulse, and particle breakup

### Performance rules

- transform and opacity only for high-frequency animations
- isolate blur layers behind `will-change`
- reduce particle density on low-power devices
- lazy mount WebGL when panel or route actually loads

## AI personalization module

### Input signals

- last 7 days search history
- last 30 days search history
- widget usage frequency
- dock click frequency
- command categories used
- dismissed widgets
- saved interests
- global trends and breaking news

### AI services

#### Behavior analysis engine

- compresses raw activity into intent clusters
- determines what the user is currently focused on

#### Layout recommender

- reorders widgets by predicted relevance
- promotes or demotes apps in the dock
- proposes temporary event panels

#### Widget suggestion engine

- recommends new widgets based on habits and active projects
- can create one-time contextual widgets

#### Assistant planner

- converts user prompts into structured UI and backend actions
- can open service panels, trigger summaries, or generate task flows

### Personalization outputs

- suggested widgets
- trend/event cards
- layout ranking
- focus mode recommendations
- assistant prompt context

## Backend API architecture

### API domains

#### `/api/dashboard`

- `GET /bootstrap`
- `GET /layout`
- `POST /layout/reorder`
- `POST /layout/focus-mode`

#### `/api/widgets`

- `GET /`
- `POST /expand/:widgetId`
- `POST /dismiss/:widgetId`
- `POST /pin/:widgetId`
- `POST /temporary`

#### `/api/news`

- `GET /signals`
- `GET /highlights`
- `POST /refresh`

#### `/api/assistant`

- `POST /chat`
- `POST /voice/transcribe`
- `POST /execute`

#### `/api/sessions`

- `POST /service/:serviceId/connect`
- `POST /service/:serviceId/disconnect`
- `GET /active`

### Backend service responsibilities

- dashboard service: composes a single dashboard payload from all modules
- widget orchestrator: creates, removes, upgrades, and deduplicates widgets
- trend ingestion: normalizes external news/trend feeds
- behavior engine: scores user relevance using activity + trends
- session vault: stores encrypted provider session metadata

## Data architecture

### PostgreSQL

Store:

- users
- secure service connections
- widget layouts
- preferences
- assistant conversations
- event history

### Redis

Store:

- dashboard bootstrap cache
- widget data cache
- rate limits
- queue states
- active trend snapshots

### Object storage

Store:

- voice recordings
- generated previews
- screenshots
- scene captures

## Deployment strategy

### Frontend

- deploy Next.js app to Vercel or a container platform with edge caching
- split WebGL and motion bundles
- use route-level and component-level lazy loading

### Backend

- deploy Express API as a container on Fly.io, Railway, Render, ECS, or Kubernetes
- isolate background workers from API pods
- autoscale dashboard bootstrap and assistant endpoints separately

### Data + infra

- PostgreSQL via managed service
- Redis via managed cache
- object storage via S3-compatible bucket
- CDN for static assets and scene textures

### Recommended environments

- development: local Docker Compose
- staging: preview frontend + shared staging API + staging Postgres/Redis
- production: multi-service deployment with monitoring and rollback

## DevOps and observability

- OpenTelemetry for frontend and backend tracing
- Sentry for UI/runtime and API errors
- Prometheus/Grafana or hosted monitoring for API, worker, and queue metrics
- feature flags for experimental widget types and motion systems

## Build order

1. Ship the dashboard shell and widget registry.
2. Add persistent sessions and service panel expansion.
3. Launch the AI behavior engine and news ingestion flow.
4. Connect Redis-backed temporary event widgets.
5. Add voice input and assistant execution planning.
6. Move prototype WebGL loader into production lazy-loaded scene modules.
