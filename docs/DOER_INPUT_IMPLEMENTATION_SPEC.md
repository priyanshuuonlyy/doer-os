# Doer Input Implementation Spec

Last updated: 2026-04-15

## Purpose

This document defines how Doer OS should support mouse, trackpad, touch, and optional camera-based gesture control without breaking the core user experience.

Doer is not a gesture-only website. It is an input-adaptive product. Gesture control is an enhancement layer on top of normal web input.

## Input Modes

### 1. Mouse

Use cases:
- precise desktop interaction
- hover states
- dense multi-panel workspace behavior

Requirements:
- all primary controls must remain clickable with a normal pointer
- hover states should never be the only way to understand an action
- clicks must respond immediately
- no animation should delay action feedback

### 2. Trackpad

Use cases:
- laptop-first usage
- horizontal rail scrolling
- multi-surface multitasking

Requirements:
- horizontal rails must support trackpad scrolling naturally
- momentum scrolling must feel smooth
- no rail should compress text to fit width
- tabs must scroll, not overlap

### 3. Touch

Use cases:
- mobile phones
- tablets
- touchscreen laptops

Requirements:
- minimum tap target size: 44x44px
- preferred important target size: 48-56px
- no floating element may cover the primary interaction zone
- no hover-only behavior
- vertical stacks should replace cramped grids on small screens

### 4. Gesture Mode

Use cases:
- premium futuristic input mode
- demo mode
- media control
- experimental navigation mode

Requirements:
- manual opt-in
- clear calibration step
- clear on/off state
- fallback to normal input at all times
- must not block mouse, trackpad, or touch

## System Architecture

### UI Stack

- frontend: React + Vite
- motion: Framer Motion
- state: local React state/hooks with room for central store later
- auth: Firebase Google auth
- AI frontend entry: `src/services/dashboardApi.js`
- main shell: `src/components/DashboardShell.jsx`

### Gesture Stack

Recommended implementation:
- `@mediapipe/tasks-vision`
- Hand Landmarker in video mode
- worker-based inference pipeline
- main-thread gesture intent engine
- virtual cursor renderer

Recommended modules:

- `src/gesture/gestureController.js`
- `src/gesture/gestureMath.js`
- `src/gesture/gestureStore.js`
- `src/gesture/gestureCalibration.js`
- `src/components/GestureCursor.jsx`
- `src/components/GestureOverlay.jsx`
- `src/hooks/useGestureMode.js`
- `src/workers/handTracking.worker.js`

## Gesture Behavior Model

### Pointer model

Use a virtual cursor, not an attempt to control the operating system cursor.

Cursor source:
- index fingertip

Primary actions:
- pinch = click
- pinch hold = drag
- two-finger vertical motion = vertical scroll
- two-finger horizontal motion = horizontal scroll
- open palm = pause gesture input

### Gesture states

Required internal states:
- `idle`
- `tracking`
- `pointing`
- `pinching`
- `dragging`
- `scrolling-vertical`
- `scrolling-horizontal`
- `paused`

### Safety gates

Gesture actions should only fire when:
- confidence exceeds threshold
- hand is stable for a minimum number of frames
- pointer movement is within smoothing tolerance
- active zone is allowed for gesture interaction

## Smoothing Rules

Do not directly map raw landmarks to cursor movement.

Required smoothing:
- temporal smoothing
- velocity-aware damping
- dead zone when nearly stationary
- bounded acceleration so cursor does not jump

Recommended:
- One Euro filter for cursor position
- simple hysteresis for gesture transitions
- separate smoothing curves for cursor movement vs scroll gestures

## Interaction Zones

Gesture control should be allowed only in whitelisted zones during the first release.

### Phase 1 safe zones

- top navigation
- orbit route strip
- chat quick actions
- chat send button
- result cards
- media controls
- horizontal tab rails

### Restricted in phase 1

- full freeform drag everywhere
- arbitrary iframe interaction
- tiny controls
- file upload flows
- browser-level text selection

## Scroll Behavior

### Vertical scroll

Input:
- two fingers raised
- vertical displacement over threshold

Output:
- `window.scrollBy`
- container-specific `scrollBy` for focused panels

### Horizontal scroll

Input:
- two fingers raised
- horizontal displacement over threshold

Output:
- used only for known horizontal surfaces:
  - topbar tabs
  - orbit strips
  - surface rails
  - media carousels

## Orb / Ambient Follow

The ambient orb or sun should follow the active pointer source.

Rules:
- mouse mode: follow actual pointer
- touch mode: react to touch origin subtly
- gesture mode: follow virtual gesture cursor
- use spring lag to create depth
- orb must never intercept pointer events

## Motion Timings

Use one motion language across all inputs.

Suggested ranges:
- hover response: 120-180ms
- panel open/close: 220-320ms
- page transition: 280-420ms
- gesture cursor lag: 90-160ms effective smoothing feel

## Accessibility Rules

- all features must remain usable without gesture mode
- all primary actions must remain reachable with mouse/touch
- keyboard support must continue to work
- gesture mode must have a visible enabled badge
- gesture mode must include a clear stop button

## Current Product Constraints

The current Doer shell already supports:
- chat-first navigation
- responsive rails
- dedicated media page
- Hyper Focus toggle
- Live AI Styling toggle
- Firebase auth

Implementation must respect these realities:
- media must not overlap chat
- mobile layouts must not compress tabs
- floating utilities must stay small and safe

## Release Strategy

### Phase 1

- input cleanup for mouse/trackpad/touch
- no overlapping tabs or floating elements
- stable rails and safe media layout

### Phase 2

- gesture mode MVP
- camera permissions
- virtual cursor
- pinch click
- vertical/horizontal gesture scrolling
- orb follow

### Phase 3

- custom gesture mappings
- per-user sensitivity settings
- drag interactions
- gesture profiles
- optional voice + gesture combined mode

