# Doer OS: MVP Architecture & Execution Roadmap

This plan outlines the architectural redesign and delivery phases for **Doer OS**—an Execution-First AI Operating System. Doer OS is designed to help users turn intentions into completed outcomes through a persistent personal 3D ORB companion, building a compounding personal moat of execution history, outcomes, and reflective learning.

---

## 📐 High-Level Architecture (MVP)

The system is split into a **Client-Side Visual Layer** (React/Next.js/Framer Motion/R3F) and a **Server-Side Intelligence & Persistence Layer** (Next.js API Routes, Firebase Auth, and Firestore).

```mermaid
graph TD
    %% Client Tier %%
    subgraph Client [Client-Side Shell: Next.js 15]
        UI[Immersive Cosmic Dashboard]
        ORB3D[Reactive 3D ORB / React Three Fiber]
        Chat[Streaming Chat & Workspace]
        TokenHUD[Token & Usage HUD]
    end

    %% Auth Tier %%
    subgraph Auth [Identity & Auth]
        FA[Firebase Auth / Google Sign-In]
    end

    %% Server Tier %%
    subgraph Server [Server-Side Logic: Next.js API Routes]
        API[API Router / api/chat]
        Exec[Execution Engine]
        Outc[Outcome & Reflection Engine]
        Token[Token & Usage Tracker]
    end

    %% Database Tier %%
    subgraph DB [Persistence Layer: Cloud Firestore]
        FS[(Firestore Collections)]
    end

    %% Third-Party Services %%
    subgraph CoreAI [Core Intelligence]
        Gemini[Google Gemini API / Official SDK]
        Search[Web Search API Mock/Live]
    end

    %% Data Flow Connections %%
    UI -->|Google Sign-In| FA
    UI -->|Stream query| API
    ORB3D -->|Interactive pulses| UI
    API -->|Intent classification| Exec
    Exec -->|ReAct steps| CoreAI
    Exec -->|Plan & Tasks| FS
    Outc -->|Generate reflections| CoreAI
    Outc -->|Update memories & goals| FS
    API -->|Deduct tokens & verify tier| Token
    Token -->|Check quota| FS
    FA -->|JWT User tokens| API
```

---

## 🗄️ Firestore Database Collection Schemas

The following Firestore collections form the backbone of the Memory Router:

1. **`users`**: User profile parameters, preferred handle, personalization layers, and current subscription tier (Free vs Pro).
2. **`sessions`**: Active user workspace states and navigation hashes.
3. **`messages`**: Chat history logs (roles: user, assistant, system) for context retrieval.
4. **`goals`**: The core target intentions formulated by the user (e.g. "Research 20 SaaS founders").
5. **`plans`**: Multi-step action plans produced by the Execution Planner.
6. **`tasks`**: Individual checklist items for each step in a plan.
7. **`outcomes`**: Compiled execution results (success status, logs, data payload).
8. **`reflections`**: AI-generated lessons learned and memory update suggestions from completed goals.
9. **`usage`**: Token consumption counts, execution counts, and quotas.
10. **`subscriptions`**: Basic user payment states (Free vs Pro).

---

## 👥 Specialized Agent Roles

1. **Product & Vision Agent** (`product_vision`): Author PRDs, track success metrics, and monitor user stories centered on "Intent -> Outcome -> Reflection".
2. **UI/Visuals Designer Agent** (`ui_designer`): Design the AMOLED-dark cosmic glassmorphism layout, Framer Motion transitions, and React Three Fiber 3D ORB.
3. **AI & Execution Agent** (`ai_execution`): Implement the Gemini API stream, the ReAct planner, tool dispatcher, and the reflection generator.
4. **Backend & Economics Agent** (`backend_economics`): Manage Firebase Auth/Firestore bindings, token quota limits, and database updates.
5. **QA & Polish Agent** (`qa_polish`): Orchestrate integration tests, responsiveness checks, and deployment configurations.

---

## 🚀 MVP Delivery Phases

### Phase 1: Landing Page, Google Auth, & Streaming ORB Chat
* **Objective**: Create the immersive cosmic visual shell and basic authenticated chat capabilities.
* **Deliverables**:
  - Immersive pre-login landing page with a central reactive 3D ORB (React Three Fiber), cosmic starfield, and Google login CTA.
  - Firebase Authentication (Google popup sign-in) integration.
  - Streaming chatbot UI showing the ORB responding in real-time using the Google Gemini API.
  - Basic usage tracker showing active token counts.

### Phase 2: Memory Router & Execution Engine
* **Objective**: Establish the persistence layer and ReAct automation planning loop.
* **Deliverables**:
  - Firestore database collection mappings (`users`, `sessions`, `messages`, `goals`, `plans`, `tasks`).
  - Memory Router: Injecting user profiles and past conversational memories into Gemini prompts.
  - Execution Engine: Taking user intentions, parsing them into plans, breaking plans into tasks, and executing them via tools (e.g., Mock Web Search, Research Writer).

### Phase 3: Outcome Engine, Token Quota Enforcement, & Polish
* **Objective**: Complete the reflection loop, enforce tier quotas, and finalize documentation.
* **Deliverables**:
  - Outcome Engine: Compiling goal results, generating reflections (lessons learned), and updating long-term memory.
  - Token/Credit System: Free (100 runs/mo) vs Pro (1000 runs/mo) tier limit enforcements and usage dashboard UI.
  - Clean Firebase deployment script instructions and architecture documentation.

---

## 🚫 Strictly Enforced Non-Goals
To meet the target MVP scope, we will **NOT** implement:
* Advanced multi-agent swarm communications (only single-agent ReAct planning loops).
* Code execution sandboxes (only planning and text/search actions).
* Creator studios, marketplace templates, or social networks.
* Enterprise subscription layers, custom domain routing, or external vector databases (Pinecone, Qdrant).
