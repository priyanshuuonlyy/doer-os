# Product Requirement Document (PRD): Doerverse (Doer OS)

## Document Metadata
- **Status**: Ready for Review
- **Author**: Product & Vision Agent
- **Target Audience**: Core Development Team, UX/UI Designers, QA Engineers
- **Version**: 1.0.0
- **Last Updated**: 2026-06-24

---

## 1. Product Vision & Executive Summary

### 1.1 Product Tagline
> Doerverse is a cinematic AI workspace for research, decision-making, and action.

### 1.2 Product Concept
Doerverse (Doer OS) is a futuristic, premium, glassmorphic AI-first operating layer that sits on top of the user's web services. It goes beyond simple chat interfaces by federating research, tracking actions, and organizing live web widgets in a unified, distraction-free environment. 

### 1.3 Target Audience
"Doers" — professionals, researchers, developers, and creators who manage high-cognitive-load multitasking environments and require automated workflows, high-trust execution, and rapid context assembly.

---

## 2. The Core Value Loop: Intent -> Plan -> Outcome -> Reflection

Doerverse is built entirely around the **Intent -> Plan -> Outcome -> Reflection** loop. The interface ensures that switching views or pages preserves the user's active task context, maintaining continuity throughout execution.

```mermaid
graph TD
    A[1. User Intent] -->|Voice / Text / Search| B(Doer AI Orchestrator)
    B -->|Generates Steps & Payloads| C{Structured Plan}
    C -->|Run Page / Composer Card| D[User Review & Approval]
    D -->|Approved| E[2. Outcome Execution]
    D -->|Edited / Cancelled| B
    E -->|Automated Actions / Connectors| F(Outcome Achievement)
    F -->|Telemetry & Results Stream| G[3. Reflection & Insights]
    G -->|User Rating / Follow-ups| H(Behavior Analysis Engine)
    H -->|Refine Persona & Layout| A
```

### 2.1 Stage 1: Intent (Capture & Voice)
- **Definition**: The entry point where the user expresses what they need to accomplish.
- **Entry Points**: 
  - Central chat composer (primary).
  - Dedicated `Voice` page supporting low-latency English (India), Hindi, and auto-detect modes.
  - Dedicated `Research` search bar.
- **Product Rule**: All main flows must start from Chat. Chat acts as the universal parser.

### 2.2 Stage 2: Plan (Structure & Review)
- **Definition**: The system maps the user's unstructured request into a clear, multi-step plan.
- **Core Interface**: The `Run` page or dynamic result cards.
- **Product Rule**: Task plans must show execution payloads and steps (e.g., specific API triggers) *before* the user grants approval. The user can edit, approve, or cancel steps.
- **Data Contract**: Follows the `doer.chat.v1` schema to return structured AI results.

### 2.3 Stage 3: Outcome (Execute & Display)
- **Definition**: Executing approved plans and rendering outcomes.
- **Integrations**: App integration layer (Notion, Gmail, WhatsApp, ChatGPT, Pulse Browser).
- **Product Rule**: The system stores draft data and session metadata securely in the `Session Vault` while directing users to native surfaces if full auth/embedding is restricted.
- **Result Presentation**: Outcome data is streamed to the Result Board with clear source references.

### 2.4 Stage 4: Reflection (Feedback & Optimization)
- **Definition**: The loop closes as the system gathers telemetry, user ratings, and usage signals.
- **Engine**: The backend `Behavior Analysis Engine` and `Layout Recommender`.
- **Product Rule**: Based on user interaction, the system dynamically reprioritizes home page widgets, customizes styling triggers, and suggests follow-up actions.

---

## 3. Pricing Tiers & Monetization Model

Doerverse uses a simple Free-vs-Pro tier model to drive adoption while covering API and infrastructure costs.

| Metric / Feature | Free Tier | Pro Tier (Premium) |
| :--- | :--- | :--- |
| **Pricing** | $0/month | $15/month (Proposed) |
| **Monthly Executions** | 100 executions/month | 1000 executions/month |
| **LLM Access** | Fallback/Standard speed models (e.g. GPT-4o-mini, standard Gemini) | Priority/High-reasoning models (e.g. GPT-4o, advanced Gemini, Kimi) |
| **Gesture Control** | Not available | Full access (MVP + customization) |
| **Voice Mode** | Standard voice input | Low-latency voice, auto-detect, visual halo |
| **App Connections** | Read-only / Manual handoffs | Write-back integrations (Notion, Gmail, etc.) |
| **Customization** | Standard layouts | Custom widget mapping, Live AI Styling |
| **Support** | Community | Priority Support (24hr SLA) |

> [!NOTE]
> An **Execution** is defined as:
> 1. Running a step-by-step task plan on the `Run` page.
> 2. Initiating a federated search query on the `Research` page.
> 3. Submitting complex reasoning commands in chat.
> Casual conversations and widget view checks do not count towards the monthly execution limit.

---

## 4. Key Performance & Financial Metrics

To track platform success and financial viability, the product team monitors the following metrics weekly:

### 4.1 Engagement Metrics
- **Weekly Active Doers (WAD)**: The count of unique authenticated users who perform at least one execution or submit 3+ chat queries in a rolling 7-day period. (Target: 15% WoW growth).
- **Tasks Completed**: Total number of tasks successfully executed via the `Run` page or chat cards. (Target: > 5 completed tasks per active user/week).
- **Outcome Completion Rate (OCR)**: The ratio of completed outcomes to generated plans:
  $$\text{OCR} = \left( \frac{\text{Tasks Completed}}{\text{Task Plans Generated}} \right) \times 100$$
  (Target: > 75% for generated plans).

### 4.2 Growth & Retention Metrics
- **Retention Rate**: Cohort retention measured at Day 1, Day 7, and Day 30. (Targets: D1 > 60%, D7 > 35%, D30 > 20%).
- **User Upgrade Rate**: Percentage of Free users upgrading to the Pro tier. (Target: > 3.5%).

### 4.3 Financial & Resource Metrics
- **Avg Tokens/User**: The average number of LLM tokens consumed per user session per day. (Target: < 50,000 tokens/user/day).
- **Cost/User**: Monthly infrastructure, database, and API costs per user. 
  - *Free Tier Target*: < $1.50/user/month (subsidized by lightweight models).
  - *Pro Tier Target*: < $10.00/user/month (leaving a healthy margin).

---

## 5. UI/UX Rules & Focus Features

### 5.1 AMOLED-Dark Glassmorphic Design
- Translucent panels with soft blur, rounded borders, and ambient orbital glow.
- Desktop and mobile layout adaptability: rails scroll horizontally rather than compressing.

### 5.2 Hyper Focus Mode
- When toggled, non-essential regions are dimmed to reduce cognitive noise, while keeping the main composer and result window bright and readable.

### 5.3 Live AI Styling
- The system automatically modifies hero copy, background visual emphasis, and accent colors based on the user's active intent and context.

---

## 6. Detailed User Stories & Acceptance Criteria

### 6.1 Intent Stage
- **User Story**: As a mobile user, I want to use voice commands in Hindi or English, so that I can capture ideas hands-free.
- **Acceptance Criteria**:
  - Voice transcribes with >95% accuracy.
  - Automatically identifies whether the user is speaking Hindi or English.
  - Displays an interim transcript and reacts visually to speaker audio levels.

### 6.2 Plan Stage
- **User Story**: As a developer, I want to see the steps of my task plan, so that I can approve or edit them before they touch my files.
- **Acceptance Criteria**:
  - Plan steps are rendered as distinct, editable cards on the `Run` page.
  - Action payloads are shown in plain, readable text (e.g. "Save draft to Notion").
  - The plan only executes once the user clicks "Approve".

### 6.3 Outcome Stage
- **User Story**: As a researcher, I want to search Wikipedia, Reddit, and Google News at the same time, so that I get a unified card summary.
- **Acceptance Criteria**:
  - The `Research` module triggers parallel federated searches.
  - Results are displayed on a structured Result Board with clickable citations.
  - Status updates show progress during ingestion.

### 6.4 Reflection Stage
- **User Story**: As a regular user, I want the system to learn my favorite workflows, so that my dashboard stays clean.
- **Acceptance Criteria**:
  - The `Behavior Analysis Engine` scores user activity and interest clusters.
  - The home dashboard re-orders and pins widgets based on active usage scores.

---

## 7. System & Observability Rules

- **API Performance**: Target latency of < 450ms for voice turn-taking. 
- **Database**: PostgreSQL with pgvector for vectorized search, Redis for caching and rate limiting.
- **Secret Management**: Never store API keys in code repository files. Use GCP Secret Manager / ECS Parameter Store.
- **Observability**: Log system events via Winston log exporter. Track `doer_voice_latency_seconds` and `doer_agent_routing_errors_total` in Prometheus. Alert on Slack/PagerDuty if API latency exceeds 2.5s for 5 consecutive calls.
