# Doer Build Roadmap

Last updated: 2026-04-15

## Objective

Ship a smoother, more interactive, more future-ready Doer OS by improving:
- UI continuity
- responsiveness
- motion quality
- media/chat usability
- optional gesture control

## Stage 1: Stability And Smoothness

Timeframe: immediate

### Goals

- eliminate remaining overlap bugs
- make desktop and mobile layouts consistently readable
- unify motion timing
- improve perceived performance

### Tasks

1. Audit every page for overflow
   - chat
   - media
   - apps
   - pages
   - research

2. Normalize rails and tab widths
   - top nav
   - orbit strip
   - surface rails

3. Reduce motion noise
   - cut redundant glows
   - reduce unnecessary transforms
   - keep one motion language

4. Improve mobile behavior
   - larger touch targets
   - fewer compressed badges
   - simpler fixed elements

### Exit criteria

- no tab overlap on common screen widths
- no chat/media interference
- clean mobile and Windows layout behavior

## Stage 2: UX Continuity

Timeframe: next sprint

### Goals

- make the product feel like one continuous task flow
- preserve state better between pages
- make context visible across tabs

### Tasks

1. Promote current query/task state across tabs
2. add "next best action" surfaces after answers
3. use more consistent page transition patterns
4. strengthen page hero logic around active context
5. keep research, media, and run tied to current task

### Exit criteria

- switching tabs feels like continuing work, not restarting
- users understand what the active task is at all times

## Stage 3: Gesture Mode MVP

Timeframe: after stage 1 and 2 are solid

### Goals

- add premium hand-controlled interaction mode
- keep normal input untouched

### Tasks

1. integrate MediaPipe Hand Landmarker
2. add camera permission and calibration screen
3. render virtual cursor
4. implement pinch click
5. implement vertical scroll gesture
6. implement horizontal rail scroll gesture
7. connect orb/sun follow to gesture cursor

### Exit criteria

- gesture mode can navigate key UI zones smoothly
- user can exit gesture mode instantly
- normal mouse/touch still work

## Stage 4: Gesture Personalization

Timeframe: later expansion

### Goals

- allow users to control sensitivity and action mapping

### Tasks

1. custom gesture mappings
2. sensitivity sliders
3. smoothing controls
4. hold-delay controls
5. dominant hand setting
6. gesture profile saving

### Exit criteria

- settings are understandable
- gesture mode feels adjustable instead of rigid

## Stage 5: Backend And Intelligence Maturity

Timeframe: parallel / after deployment readiness

### Goals

- connect hosted frontend to deployed backend
- make AI routing production-real
- improve research trust

### Tasks

1. deploy backend API
2. connect `VITE_API_BASE_URL` to live backend
3. verify provider adapter in production
4. enable production research mode
5. improve source/result board visual hierarchy

### Exit criteria

- hosted Doer uses real backend AI path
- research/chat/brainstorm behave consistently in production

## Priority Order

Highest priority:
1. UI stability
2. responsive smoothness
3. task continuity
4. backend production path
5. gesture mode MVP

Reason:
- gesture mode is valuable, but unstable core UI will ruin the experience before gesture mode helps it

## Weekly Execution Model

### Week 1

- chat/media polish
- nav/rail polish
- mobile spacing fixes
- motion cleanup

### Week 2

- context continuity across tabs
- better next-action surfaces
- result board cleanup

### Week 3

- gesture mode MVP
- calibration
- cursor + click + scroll

### Week 4

- gesture settings
- backend/live AI production wiring
- refinement pass

## Success Definition

Doer succeeds when:
- it feels stable and premium on desktop
- it feels clean and effortless on mobile
- it preserves context while the user moves through the product
- it offers gesture mode as a futuristic but optional enhancement

