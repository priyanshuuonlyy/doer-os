# Universal Web Hand-Gesture Control System — Research, Learning Report & Multi-Agent Implementation Playbook

> **How to use this file with any AI coding agent or team:**
> Drop or attach this file into any coding agent chat (Antigravity, Cursor, Claude Code, ChatGPT, Codex, etc.) alongside your web repository. An agent reading this file will automatically understand the product architecture, camera/vision pipeline, mathematical algorithms, website-specific adaptation rules, CSS/DOM traps to avoid, and a multi-agent execution plan to build a production-smooth 60/120fps gesture control system on your site.

---

## Quick Drop-In Prompt for Any AI Coding Agent

Copy and send this alongside the file when starting on a new project:

```text
Read UNIVERSAL_GESTURE_SYSTEM_PLAYBOOK.md completely.
Audit this repository first (framework, bundler, CSP/headers, scroll containers, modals, media/iframes, mobile layout), classify the site's usage archetype(s) from Section 5, and propose or execute the Multi-Agent Implementation Plan from Section 6 adapted to this codebase.
```

---

## 1. Executive Summary & Feature Presentation

Modern web gesture control should treat the webcam hand tracker as a **spatial human-input device**, not a toy canvas demo. Users expect mouse-class precision on small buttons, iPadOS-grade inertia scrolling at 60–120fps, zero accidental clicks when bending fingers, and uninterrupted support for mouse, trackpad, touch, and keyboard at all times.

### Core Design Pillars

1. **Opt-In Progressive Enhancement**: Mouse, trackpad, touch, and keyboard stay active; moving a physical mouse restores the native cursor cleanly.
2. **Decoupled Dual-Loop Runtime**: Camera ML inference (`24–40 Hz`) never blocks display rendering or scrolling (`60–120 Hz` `requestAnimationFrame`).
3. **Invariant Geometry**: Finger detection works regardless of hand rotation, tilt, or camera distance by measuring wrist-radial progression and palm-normalized ratios rather than rigid screen `Y` comparisons.
4. **Adaptive Filtering (`OneEuroFilter`) + Hysteresis**: Stationary hands lock rock-steady onto small targets while rapid hand sweeps travel edge-to-edge with near-zero lag; macro poses require sustained frame consensus (`createPoseStabilizer`) so single-frame landmark glitches never break scrolling or clicks.
5. **Zero-Rerender Telemetry**: High-frequency `21`-point hand skeletons update `<canvas>` and virtual cursor transforms via refs/subscriptions and GPU `translate3d(...)`, never React `setState` on every frame.
6. **Browser-Safe DOM/CSS Isolation**: Prevents CSS `perspective`, `filter`, `backdrop-filter`, and `scroll-behavior: smooth` from breaking fixed cursors, cross-origin `<iframe>` compositing, or programmatic scrolling.

### End-to-End Architecture

```mermaid
flowchart LR
  Cam["Webcam Stream (480x360 @ 30fps)"] --> Vision["MediaPipe HandLandmarker (@mediapipe/tasks-vision, VIDEO mode)"]
  Vision -->|21 Normalized Landmarks| Pure["Pure Math & Pose Engine (gestureControl.js)"]
  Pure -->|Point / Pinch / Scroll / Palm / Fist| Runtime["Decoupled Runtime (useGestureCursor.js)"]
  Pure -->|OneEuroFilter + ScrollController| Compositor["60/120Hz requestAnimationFrame Loop"]
  Compositor -->|GPU translate3d| Cursor["Virtual Cursor Overlay (#doer-gesture-cursor)"]
  Compositor -->|behavior: instant + consumeScrollChain| DOM["Target Scroll Chain / Active UI Elements"]
  Runtime -->|Ref PubSub (0 React Re-renders)| HUD["Floating Calibration HUD & 21-pt Skeleton PiP"]
```

---

## 2. Complete Gesture Vocabulary & UX Contract

Every gesture maps to a clear user action, feedback state, and anti-glitch safeguard:

| Gesture | Hand Pose Geometry | Primary Action | Visual Feedback | Anti-Error Safeguard |
| :--- | :--- | :--- | :--- | :--- |
| **Point & Hover** | Index extended; middle, ring, pinky curled | Move virtual cursor, dispatch hover lifecycle (`data-gesture-hover`) | Cyan/ice glowing ring + target label pill | Active FOV margins + One Euro filter deadzone |
| **Pinch Click** | Thumb + index tip ratio closes below `pinchCloseRatio` (`0.27 * palmSize`), then releases above `0.39 * palmSize` | Primary `pointerdown` -> `pointerup` -> `.click()` / safe input `.focus({ preventScroll: true })` | Ring contracts bright green + click ripple + status pill | **Zero-drift anchor lock**: cursor freezes at pinch onset until drag threshold (`16px`, `140ms`); **`220ms` post-scroll pinch guard** |
| **Pinch Hold & Drag** | Pinch closed + moved `>= 16px` after `>= 140ms` | Continuous `pointermove`/`mousemove` with `buttons: 1` | Violet ring + `"Dragging"` label | Requires both distance (`16px`) and hold time (`140ms`) |
| **Dwell-to-Click** *(optional)* | Hover stationary inside `20px` radius over interactive target (`750ms`) | Accessibility / low-mobility click without pinching | Circular SVG progress arc around cursor | Disabled by default; `950ms` cooldown after firing |
| **2-Finger Scroll (2D)** | Index + middle extended; ring + pinky curled (`exitGraceFrames: 4`) | Smooth vertical (`y`) or horizontal (`x`) scrolling + fast-flick inertia | Amber ring + `"Scroll"` label + `gesture-scrolling-active` mode | Tracked from **MCP knuckle midpoint** (`lm[5]+lm[9]`), `behavior: 'instant'`, boundary-chained container fallback |
| **Open Palm Swipe** | All 4 fingers extended; horizontal travel `>= 0.16` in `<= 900ms` (`|dx| >= 1.3|dy|`) | Switch routes / tabs (`next-page` / `previous-page`) | Status confirmation (`Next page` / `Previous page`) | `950ms` global action cooldown prevents repeat triggers |
| **Open Palm Hold** | All 4 fingers held steady (`drift <= 0.05..0.055`) for `850ms` | Toggle Pause / Resume hand tracking | Circular progress ring (`Hold to pause` / `Hold palm to resume`) | Only gesture active while paused (`140ms` eco poll interval) |
| **Closed Fist Hold** | `0` fingers extended + thumb separated from index (`>= 0.27 * palmSize`) for `780ms` | Dismiss active modal, drawer, popover, or expanded card (`close-surface`) | Progress arc (`Hold fist to close`) | `780ms` sustain gate avoids accidental closes |
| **Custom Hand Sign** *(optional)* | Finger trail (`<= 90` frames) resampled to `32` points + normalized | Personalized gesture login / unlock / shortcut (`compareLandmarks >= 0.72`) | Particle trail + live match percentage meter | Dynamic Time Warping (`useDTW`, Sakoe-Chiba band = `10`) |

---

## 3. Deep Research & Engineering Learnings (Real Bugs & Proven Solutions)

Everything below was uncovered and verified through real multi-tab debugging, unit testing, and browser inspection in `DOER_OS`:

### 3.1 Pinch Self-Cancellation & Orientation Failure
- **Failure Mode**: Early pose classifiers checked upright screen coordinates (`tip.y < pip.y`) and required `isPointer` (`indexExtended === true`) to allow pinching. The moment a user bent their index finger downward toward the thumb to click, `indexExtended` flipped `false`, canceling the pinch *before* thumb-index contact finished. Sideways or tilted hands also failed.
- **Proven Fix**:
  1. Compute wrist-radial extension: `wristToTip > wristToPip + Math.max(0.018, palmSize * 0.12)` with MCP-to-tip ratio fallback (`mcpToTip > mcpToPip * 1.18 && wristToTip > wristToPip`), falling back to `tip.y < pip.y - 0.018` only if wrist/MCP spacing collapses (`< 0.02`).
  2. Define `palmSize = Math.max(dist(lm[0], lm[9]), dist(lm[5], lm[17]), 0.08)` and decouple `canPinch`: keep pinching eligible when middle/ring/pinky are curled and `dist(wrist, indexTip) > palmSize * 0.85 || indexExtended`.
  3. Normalize pinch distance as `pinchRatio = dist(thumbTip, indexTip) / palmSize` with dual hysteresis thresholds (`pinchCloseRatio: 0.27`, `pinchOpenRatio: 0.39`), while still supporting raw 2-argument threshold calls for legacy compatibility.

### 3.2 Camera Edge Cut-Off & Rest-Jitter vs Flick Lag
- **Failure Mode**: Raw `[0..1]` MediaPipe coordinates force users to push their hand outside the webcam's field of view to click edge buttons (topbars, sidebars, bottom navs). Fixed exponential moving averages either jitter wildly on tiny buttons or lag heavily on fast cross-screen sweeps.
- **Proven Fix**:
  1. **Active Camera-Margin Remapping** (`mapLandmarkToViewport`): Crop the active gesture box inside `marginX: 0.13`, `marginTop: 0.10`, `marginBottom: 0.17`, apply `mirrorX` + `sensitivity` around `0.5`, and clamp cleanly within `[4, viewport - 4]`.
  2. **2D One Euro Filter** (`createOneEuroFilter`): Lowers cutoff near zero velocity (`minCutoff`) with a sub-pixel resting deadzone (`deadzonePx`), then scales cutoff dynamically (`minCutoff + beta * speed`) during rapid movement. Provide 3 tuned presets:
     - `snappy`: `{ minCutoff: 2.1, beta: 0.055, deadzonePx: 0.8 }`
     - `balanced`: `{ minCutoff: 1.25, beta: 0.028, deadzonePx: 1.4 }`
     - `smooth`: `{ minCutoff: 0.85, beta: 0.015, deadzonePx: 2.0 }`

### 3.3 Why Gesture Scrolling Stutters, Drops, or Breaks — and How to Make It 60/120fps Silky
During stress-testing across long dashboards, chat feeds, and embedded web views, **eight concrete bugs** caused lag and broken scroll behavior:

1. **Full-App React Re-Render Storms**: Storing per-frame `landmarks` in React state at 20Hz plus pushing un-deduplicated `status` objects every 85ms caused `<App />` and an entire 8,500-line `<DashboardShell />` to re-render 20–32 times/sec during tracking. Removing dead scroll-velocity `requestAnimationFrame` state loops and switching HUD landmarks to a **ref + `subscribeLandmarks` pub/sub** with status key deduplication drops React re-renders during scrolling to **zero**.
2. **Camera FPS Coupling (`requestVideoFrameCallback`)**: Calling scroll updates & momentum decay inside the webcam frame callback locked motion to 15–30Hz camera cadence. Splitting into a **vision loop** (reads camera frames) and a **display `requestAnimationFrame` compositor loop** interpolates both cursor motion and `createScrollController().step(now)` smoothly at `60–120 Hz`.
3. **CSS `scroll-behavior: smooth` Queue Lag**: Calling `element.scrollBy({ top: dy, behavior: 'auto' })` respects CSS `scroll-behavior: smooth` (e.g., on chat panes like `.gemini-body`), starting sluggish overlapping browser tween animations every frame. Always pass **`behavior: 'instant'`** on JS scroll ticks (with safe property assignment fallback) so the `60/120Hz` physics controller owns timing completely.
4. **Deadband Eating Slow Scrolls**: Dropping `hypot(dx, dy) <= 4.5` and moving on jumps lost slow scrolling pixels completely. `createScrollController()` keeps `anchor` stationary inside a tight `0.9px` deadzone so steady slow travel accumulates cleanly, drains queued displacement exponentially (`1 - Math.pow(0.42, dtFrames)`), and accumulates fractional remainders (`remX`/`remY` -> `Math.trunc`).
5. **Fingertip `landmarks[8]` Scroll Jitter**: Tracking index fingertip vertical movement injects huge oscillation whenever two fingers flex slightly. Anchoring scroll displacement to the **knuckle bridge midpoint** (`(landmarks[5] + landmarks[9]) * 0.5`) isolates pure hand translation.
6. **Pinned Inner Container Lockups**: Selecting the nearest scrollable ancestor via `scrollHeight > clientHeight + 2` accidentally locked onto flexbox subpixel wrappers or an inner box already at `scrollTop === 0` (preventing upward scroll on the page). Require `scrollSize > clientSize + 6` (and minimum dimensions `clientHeight >= 36`, `clientWidth >= 48`), build an ordered **scroll chain** `[innermost ... mobileScroller ... window]`, and let `consumeScrollChain()` check `after - before` so pinned or detached containers fall through to outer page scrollers automatically — even when hovering cross-origin `<iframe>`s or `null`.
7. **Inertial Coast Overshoot on Careful Stops**: Firing momentum after the user paused deliberately makes links overshoot. Track `lastInputAt` and clear inertial coast velocity (`coastVx`, `coastVy`) whenever the hand held steady (`> 110ms`) prior to releasing the scroll pose; only fast flick releases glide (`Math.pow(0.91, dtFrames)`).
8. **Layout Thrashing & Paint Storms While Scrolling**: Dispatching `document.elementFromPoint` and synthetic `pointermove` events every frame *while scrolling* triggers synchronous layout recalculations, cursor-particle DOM churn, and CSS `:hover` box-shadow repaints across sliding cards. Skip hover/pointer hit-testing completely during scroll/coast, and toggle `body.gesture-scrolling-active` in CSS to disable expensive `.cursor-particle` spawns and heavy card hover hit-tests during scroll motion.

### 3.4 CSS Stacking, Fixed Cursors, Mobile Overlaps & `<iframe>` Compositing Traps
- **`position: fixed` Cursor Trapped Above Bottom of Page**: Any CSS `perspective`, `transform`, or `filter` on a container wrapping a `position: fixed` cursor/halo creates a new containing block. Result: the cursor halo freezes inside the initial viewport and cannot follow the pointer to the bottom of long scrolled pages. **Fix**: Never put `perspective` on root `.spatial-container` shells (apply it only on local leaf cards if needed), and **React-portal (`createPortal`)** floating cursor/halo overlays directly to `document.body`.
- **Cross-Origin `<iframe>` Displacement (`Pages` / YouTube embeds)**: Placing cross-origin OOPIF `<iframe>`s inside ancestors with CSS `filter: blur(...)`, `backdrop-filter`, `perspective`, or Framer Motion `y`/`scale` transforms causes Chromium Viz compositing to render dark ghost rectangles shifted hundreds of pixels away during scroll. **Fix**: Disable `filter`/`transform` on page transition wrappers (`opacity` fade only) and disable `backdrop-filter`/hover transforms on panels hosting `<iframe>` embeds.
- **Uncompiled Utility Classes**: Always verify CSS toolchain configuration before relying on utility classes (e.g. missing `@tailwind utilities` collapses spacing and flex layout into 1-letter wraps). Keep critical HUD/cursor/scroll styles in standalone semantic CSS.
- **Mobile Floating Button & Nav Collisions**: Position HUDs and audio/media launchers cleanly above bottom navigation bars (`>= 88–96px` bottom clearance at `max-width: 768px`), and ensure no `calc(100dvh)` overflow pushes navs off-screen.
- **Framer Motion vs CSS `transform` Centers**: Applying `<motion.div animate={{ y: 0 }}>` to an element using `left: 50%; transform: translateX(-50%)` strips the `translateX(-50%)` offset and pushes toolbars off the right viewport edge. Center horizontally with `left: 0; right: 0; margin-inline: auto;` instead.

### 3.5 Packaging, WASM Assets & Multi-Camera Reliability
- **Local WASM Self-Hosting**: CDN latency or CSP rules can stall `@mediapipe/tasks-vision`. Copy `vision_wasm_internal.{js,wasm}` and `vision_wasm_nosimd_internal.{js,wasm}` into `public/mediapipe/wasm/`, probe with a `HEAD` request first, and fall back seamlessly to jsDelivr CDN (`@1.0.0`).
- **Never Poison Failed Promises**: Always set `visionTasksPromise = null` inside the `catch` block of `loadVisionTasks()`, otherwise a transient offline startup permanently bricks gesture loading until page reload.
- **GPU-to-CPU Fallback & Transient Inference Recovery**: Wrap `HandLandmarker.createFromOptions` (`GPU` first -> `CPU` fallback) and allow up to `5` consecutive transient `detectForVideo` frame errors before disabling, maintaining monotonically increasing integer `timestampMs`.
- **Dual-Camera Conflict Prevention**: Only one webcam session (`MediaStream`) can reliably hold a camera on Windows/macOS. Use explicit event handoffs (`doer:gesture-suspend` when opening a dedicated calibration/demo page -> `60ms` track release settle -> `doer:gesture-resume` on exit) rather than opening two concurrent `getUserMedia` tracks.

---

## 4. Technical Architecture & Module Contracts

An application integrating this system should separate pure testable math from browser/DOM side effects and UI chrome:

### Module Breakdown

| Layer | Responsibility | Target File Example | Dependencies |
| :--- | :--- | :--- | :--- |
| **1. Vision Loader** | Resolves local/CDN WASM assets, loads `@mediapipe/tasks-vision`, manages GPU/CPU fallback, maps camera errors | `src/services/gestureVision.js` | `@mediapipe/tasks-vision` |
| **2. Pure Gesture Math** | Finger extension, `canPinch`, pinch ratio hysteresis, FOV mapping, `OneEuroFilter`, `PoseStabilizer`, `consumeScrollChain`, `createScrollController`, `DEFAULT_GESTURE_SETTINGS` | `src/services/gestureControl.js` | Pure JS (zero DOM/React -> testable in Node!) |
| **3. Custom Gesture DTW** *(optional)* | Resamples & normalizes trajectories, computes Sakoe-Chiba banded DTW similarity (`0..1`) | `src/hooks/useDTW.js` | Pure JS |
| **4. Runtime Hook / Engine** | Webcam lifecycle, decoupled vision + `60/120Hz` scroll loops, hit-testing, synthetic pointer dispatch, zero-rerender landmark pub/sub | `src/hooks/useGestureCursor.js` | `gestureVision`, `gestureControl` |
| **5. Persistent HUD & Guide** | Mini skeleton `<canvas>` (via `subscribeLandmarks`), pause/resume/stop controls, live calibration popover (`sensitivity`, `scrollSpeed`, `naturalScroll`, `smoothingPreset`, `handedness`, `dwellClickEnabled`, `mirrorX`, `showCameraPreview`) | `src/components/GestureHud.jsx` | DOM `<canvas>` + Framework UI |
| **6. Host App Shell Adapter** | Persists settings in `localStorage`, wires route swipe (`next-page`/`previous-page`) & `close-surface` listeners, syncs `CursorHalo` portal | App Root / Shell (`App.jsx` / Router) | Host Router & Modals |

### Calibration Settings Schema (`localStorage` JSON)

```json
{
  "dwellClickEnabled": false,
  "dwellClickMs": 750,
  "handedness": "auto",
  "mirrorX": true,
  "naturalScroll": false,
  "pinchCloseRatio": 0.27,
  "pinchOpenRatio": 0.39,
  "scrollSpeed": 1.15,
  "sensitivity": 1.0,
  "showCameraPreview": true,
  "smoothingPreset": "balanced"
}
```

### Custom Window Events Contract
- `doer:gesture-suspend` / `doer:gesture-resume`: Pause global tracking while another route/modal exclusively uses the webcam.
- `doer:gesture-action` (`{ detail: { action: 'next-page' | 'previous-page' | 'close-surface' | 'pause-toggle' } }`): Decouples gesture macro commands from whatever router, modal stack, or drawer system the website uses.

---

## 5. Website-Usage Adaptation Matrix (Implement on *Any* Website)

Before writing code, classify the target website by its primary interaction pattern and apply the matching configuration & DOM rules:

| Website Type | Examples | Recommended Presets | Scroll Chain & Container Rules | Click / Drag / Macro Adaptation | Key Pitfalls to Avoid |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. SaaS / Multi-Panel Dashboards** | Analytics suites, Notion-like apps, Doer OS | `smoothing: 'balanced'`, `scrollSpeed: 1.15`, `dwellClick: false` | Chain `card/pane -> main workspace -> window`. Lock axis aggressively so diagonal wobble doesn't jerk horizontal kanban/tab rails | Enable pinch drag (`DRAG_START_PX: 16`, `140ms`); map fist-hold to close modals/drawers | Remove `perspective` from outer shells; disable hover transitions during active scrolling (`gesture-scrolling-active`) |
| **2. Long-Form Reading, News & Docs** | Blogs, Wikipedia, documentation hubs, newsletters | `smoothing: 'smooth'`, `scrollSpeed: 1.35`, `dwellClick: false` | Prioritize `document.scrollingElement` vertical chain; bias heavily against accidental horizontal pan (`dx > dy * 1.8`) | Disable unintended drag selection across prose paragraphs (`user-select` safe); map palm swipe to `history.back()` / next article | Avoid firing click when two fingers drop after long reading scroll (`220ms` pinch guard is essential) |
| **3. AI Chat, Feeds & Messaging Apps** | ChatGPT/Gemini UIs, Slack/Discord clones, social timelines | `smoothing: 'balanced'`, `scrollSpeed: 1.2`, `naturalScroll: optional` | Target message feed pane first, falling through cleanly to `window` when feed is short; **force `behavior: 'instant'`** on CSS `scroll-behavior: smooth` panes | Keep textarea focus non-scrolling (`focus({ preventScroll: true })`) on pinch click; add safe gesture zones for Send/Prompt pills | Never let `scrollIntoView({ behavior: 'smooth' })` fight active gesture scrolling |
| **4. Video, Music & Media Players** | YouTube/Spotify clones, streaming portals, podcasts | `smoothing: 'balanced'`, `scrollSpeed: 1.0`, `dwellClick: false` | Vertical scroll over page playlist; allow horizontal swipe/drag on custom seek/volume bars | Bind `palm-swipe` to Previous/Next track; map custom pose or central button dwell to Play/Pause; handle cross-origin player `<iframe>`s cleanly | Never trap scroll when hovering a cross-origin `<iframe src="youtube.com">`; `buildScrollChain(null, 'y')` falls back to outer `window` |
| **5. 3D, Canvas, Maps & Interactive Labs** | Three.js/WebGL worlds, Figma-like canvases, games, data viz | `smoothing: 'snappy'`, `deadzonePx: 0.8`, `sensitivity: 1.15` | Lock page scroll inside full-bleed canvas (`touch-action: none` + pause page scroll or restrict scroll zone outside `<canvas>` if camera pan owns 2 fingers) | Lower pinch drag latency (`DRAG_START_PX: 10`, `90ms`) for smooth sculpting/orbiting; avoid running two concurrent WebGL/Three loops at `DPR > 1.6` | Suspend global gesture cursor (`doer:gesture-suspend`) whenever an interactive canvas claims exclusive camera access |
| **6. E-Commerce, Forms & Data Tables** | Checkout flows, admin tables, booking tools | `smoothing: 'smooth'`, `pinchCloseRatio: 0.25`, `dwellClickEnabled: true` *(accessible mode)* | Chain sticky table wrappers (`overflow-x: auto`) -> vertical page scroller | Enforce strict `zero-drift pinch` anchor + generous `INTERACTIVE_SELECTOR` matching custom checkboxes, cards, `<select>`, and `label`s | Never block physical mouse, touch, or keyboard tabbing; require explicit pinch/dwell confirmation on destructive checkout actions |
| **7. Mobile Web, PWAs & Low-End Devices** | Capacitor/Cordova apps, mobile Safari/Chrome, low-power Chromebooks | Camera `480x360 @ 24-30fps` or `320x240`; `CPU` fallback; coarser `paused` poll `140–200ms` | Detect scrollable `.mobile-scroll-shell` containers explicitly before falling back to `window` | Hide cursor only when hand active; float HUD/toggle buttons safely clear (`>= 88px`) of fixed bottom mobile nav bars; keep min tap target `>= 44x44px` | Do not depend on `@media (pointer: fine)` alone; gate mobile GPU particle trails off cleanly |

---

## 6. Multi-Agent Implementation Plan (Ready for Autonomous Orchestration)

If you want a team of specialized AI agents (e.g. Antigravity Subagents / Swarm, `/teamwork`, or sequential passes) to implement this on **any** codebase, organize the work into **5 distinct agent roles across 5 phases**:

```mermaid
flowchart TD
  P1["Agent 1: Repo, Scroll & CSS Auditor"] --> P2["Agent 2: Pure Math & Scroll Engine Builder"]
  P1 --> P3["Agent 3: Vision Loader & Dual-Loop Hook"]
  P2 --> P3
  P3 --> P4["Agent 4: HUD, Route Adapter & Performance Guard"]
  P1 --> P4
  P4 --> P5["Agent 5: Unit Test, Headless Build & Browser Verifier"]
```

### Agent Roster & Execution Briefs

#### Agent 1 — Repository, Scroll & Compositing Auditor *(Read-Only Discovery)*
- **Owns**: Reconnaissance report before editing.
- **Tasks**:
  1. Inspect `package.json`, bundler config, CSP headers, and router type (hash, history, Next App Router).
  2. Identify **every real scroll container** (root `window`, custom `.mobile-scroll-shell`, chat panes with `scroll-behavior: smooth`, horizontal carousels/tabs, `<iframe>`s).
  3. Audit CSS for **Compositing Hazards**: ancestor `perspective`, `transform`, `filter`, `backdrop-filter`, or global `requestAnimationFrame` React state loops that break `position: fixed` cursors or cross-origin iframes.
  4. Identify fixed UI zones (topbars, bottom mobile navs, floating audio/chat widgets) so the Gesture HUD never overlaps critical buttons.
- **Done looks like**: A clear inventory of root scrollers, CSS fixes needed, interactive selectors to support, and chosen Website-Usage Archetype(s) from Section 5.

#### Agent 2 — Pure Math, Pose & Scroll Engine Builder
- **Owns**: `gestureControl.js` (zero-DOM pure logic module) + unit test suite (`gestureControl.test.js`).
- **Tasks**:
  1. Implement `getPalmSize`, wrist-radial `isFingerExtended`, `classifyHandPose` (returning knuckle-midpoint `scrollAnchor` + decoupled `canPinch`), `updatePinchState` (scale-normalized hysteresis), `mapLandmarkToViewport`, `createOneEuroFilter`, `createPoseStabilizer`, `consumeScrollChain`, and `createScrollController`.
  2. Export `DEFAULT_GESTURE_SETTINGS` and `SMOOTHING_PRESETS` tailored to the target site's Section 5 profile.
  3. Write unit tests validating: upright + sideways + tilted hands, curled pinch (non-cancelling), edge mapping, One Euro rest stability vs fast motion, pose flicker grace frames, scroll chain boundary fallback (including throwing/detached elements), and fractional-remainder 60/120Hz scrolling + flick inertia.
- **Done looks like**: Pure JS module passes 100% of Node unit assertions without needing a browser or webcam.

#### Agent 3 — Vision Loader & 60/120Hz Runtime Loop Builder
- **Owns**: WASM asset setup, `gestureVision.js`, and `useGestureCursor.js` (or framework-agnostic controller class).
- **Tasks**:
  1. Install `@mediapipe/tasks-vision` and copy WASM binaries into `public/mediapipe/wasm/`.
  2. Implement `loadVisionTasks()` (local first -> CDN fallback, clear rejected promises) and `createHandLandmarker()` (`GPU` -> `CPU` delegate fallback) + human-friendly `getCameraErrorMessage`.
  3. Build the decoupled dual-loop controller:
     - Camera loop (`requestVideoFrameCallback` + RAF fallback, monotonic `detectForVideo` timestamps, transient error tolerance).
     - `60/120Hz` `requestAnimationFrame` compositor loop (cursor chase interpolation, `scrollController.step()`, `consumeScrollChain()` with `behavior: 'instant'`, `body.gesture-scrolling-active` toggle).
     - Zero-rerender `subscribeLandmarks` pub/sub + deduplicated `setStatus`, `220ms` `postScrollPinchGuardUntil`, zero-drift pinch drag, physical mouse yield, `doer:gesture-suspend`/`resume` support, and full cleanup on unmount.
- **Done looks like**: Clean runtime lifecycle with zero memory/camera track leaks and zero per-frame React/framework re-renders.

#### Agent 4 — HUD, App Integration & Compositing Polish
- **Owns**: `GestureHud`, app root opt-in toggle/settings persistence, router macro handler, and CSS safety patches.
- **Tasks**:
  1. Build floating `GestureHud` with `<canvas>` skeleton preview driven via `subscribeLandmarks`, Pause/Resume, Guide, Calibration popover (`sensitivity`, `scrollSpeed`, `naturalScroll`, `smoothingPreset`, `handedness`, `dwellClickEnabled`, `mirrorX`), and Stop button.
  2. Wire host router & modal/drawer stack (`next-page`, `previous-page`, `close-surface` listeners), plus portal any cursor-following halo/orb to `document.body` cleanly.
  3. Patch CSS hazards discovered by Agent 1 (`.spatial-container` free of root `perspective`, `.gesture-cursor` z-index & click ripple, `body.gesture-scrolling-active` hover/particle suppression, responsive HUD clearance on mobile).
- **Done looks like**: Full production UI with opt-in activation, accessible keyboard/mouse fallbacks, and clean mobile clearance.

#### Agent 5 — Verification, Build & Performance QA
- **Owns**: Automated tests, bundler verification, and live browser QA.
- **Tasks**:
  1. Run unit test suite and production build (`vite build` / framework build), verifying `dist/mediapipe/wasm/` assets are copied intact.
  2. Verify desktop (`1280×800`+) and mobile (`390×844`) layouts in a real browser: HUD toggle, calibration persistence in `localStorage`, error-free `getUserMedia` denial/missing-camera handling, smooth `requestAnimationFrame` scroll frame timing across tall views, bottom-of-page fixed cursor tracking, and zero console/page errors.
  3. Ensure any service worker (`sw.js`) cache version is bumped and static HTML headers avoid stale app shells.
- **Done looks like**: Passing unit tests, green production build, verified WASM asset delivery, and verified live UI/scroll metrics.

---

## 7. Production Checklist Before Shipping Any Site

- [ ] **Local WASM binaries present**: `public/mediapipe/wasm/vision_wasm_internal.{js,wasm}` and `nosimd` variants exist and serve with HTTP `200`.
- [ ] **Opt-in UX**: Webcam stays inactive until explicit user click (`Hand Control` / calibration entry), and physical pointer/touch works uninterrupted.
- [ ] **Zero per-frame UI state**: Landmarks draw via refs/canvas subscriptions; status callbacks deduplicate unchanged states.
- [ ] **Smooth `60/120Hz` scroll**: Uses `behavior: 'instant'` + subpixel remainder accumulator + knuckle midpoint anchor + `consumeScrollChain` fallback.
- [ ] **No pinch-after-scroll glitches**: `220ms` pinch guard + zero-drift anchor (`16px`/`140ms` drag threshold).
- [ ] **Compositing & fixed-cursor safety**: No `perspective`/`filter` trapping `position: fixed` overlays; `GestureHud` clears mobile bottom navs (`>= 88px`); `gesture-scrolling-active` disables hover/particle thrash.
- [ ] **Clean teardown**: Switching tabs/routes or hitting Stop stops all `MediaStreamTrack`s, closes `HandLandmarker`, cancels both RAF and `videoFrameCallback`, and removes cursor DOM nodes & body classes.
