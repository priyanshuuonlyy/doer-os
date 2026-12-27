# Doer UI/UX Product Rules

Last updated: 2026-04-15

## Product Principle

Doer should feel like one intelligent workspace, not a collection of disconnected tabs.

The user journey should always be:
- arrive
- ask
- verify
- act
- continue without losing context

## Core UX Rules

### 1. Chat Is The Origin

- Chat is the primary working surface.
- Users should not need to decide between many equally loud starting points.
- Every major flow should be reachable from Chat.

### 2. Tabs Represent Task States

- `Research`, `Voice`, `Media`, `Run`, `Apps`, and `Pages` should feel like expansions of the same task.
- Tab switching must preserve current context.
- The current query or task should remain visible or inferable when changing pages.

### 3. No Visual Fighting

- One primary surface per page
- One strongest glow per focused area
- One main action per section
- No competing floating panels over primary actions

### 4. Motion Must Explain State

Motion is allowed only when it helps the user understand:
- where they are
- what changed
- what became active
- where to look next

Motion is not decoration.

## Layout Rules

### Topbar

- must remain readable on desktop and mobile
- never overlap or clip text
- must scroll horizontally under narrow widths
- active state must be obvious without relying on hover

### Orbit/Page Rails

- rails must scroll horizontally
- cards must have a minimum readable width
- labels must not collapse into unreadable text
- inactive items may simplify visually, but not become unusable

### Chat Page

- composer must always be visible
- send action must always remain reachable
- no floating media or widget may cover the composer
- result cards should support quick next actions

### Media Page

- media belongs inside its own page
- non-media pages may show only a compact launcher, not a full floating player
- controls must stack gracefully on smaller devices
- search, queue, and now-playing state should remain understandable without clutter

### Research Page

- evidence should be easier to read than the decoration around it
- source cards should be stable in height
- trust and validation labels should be visually clear
- search input, source results, and AI summary should feel linked

### Apps and Pages

- apps are action endpoints
- pages are saved context
- neither page should feel like a dumping ground
- every card should have a visible purpose

## Density Rules

- use spacious layout on desktop
- reduce horizontal complexity before shrinking text
- on mobile, stack first, then simplify
- avoid tiny badges if they do not communicate strong value

## Typography Rules

- heading hierarchy must be stable across all pages
- mobile headings must never dominate the whole viewport
- body copy should stay compact and scannable
- pill/badge text must remain readable at small sizes

## Glassmorphism Rules

- AMOLED black is the base canvas
- glass surfaces should remain translucent, not muddy
- border color should support hierarchy, not create noise
- blur must be reduced on smaller or weaker devices if performance dips

## Focus Rules

Hyper Focus exists to reduce noise, not remove understanding.

When Hyper Focus is on:
- inactive regions may dim
- active region stays bright and clear
- the system must not hide essential controls

## Responsive Rules

### Desktop

- exploit whitespace
- allow parallel surfaces
- keep rails and side stacks stable

### Tablet

- collapse from multi-column to two-column or one-column safely
- do not keep desktop-only density

### Mobile

- vertical flow first
- tabs and rails scroll horizontally
- fixed utilities must be minimal
- media and chat must never overlap

## Input Rules

The interface must work smoothly with:
- mouse
- trackpad
- touch
- optional gesture mode

No critical task may depend on hover-only behavior or gesture-only behavior.

## Feature Truth Rules

Do not market something as live unless it is live in the actual product path.

Current truth:
- Firebase Google auth is configured
- responsive shell is live
- client-side YouTube fallback is live
- backend AI architecture exists
- hosted frontend is not yet fully attached to a live deployed backend API

## Product Feeling

Doer should feel:
- cinematic
- calm
- precise
- futuristic
- trustworthy

Doer should not feel:
- noisy
- cramped
- unstable
- overly experimental
- visually crowded

