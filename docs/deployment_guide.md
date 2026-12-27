# Doer OS: Production Deployment Guide

This guide details the procedures for containerizing the backend, configuring environments, managing secrets, executing rollbacks, and setting up production monitoring for **Doer OS**.

---

## 1. Local Docker Build & Execution

To test the containerized backend locally, execute the commands from the `DOER_OS` root directory (the parent of `backend` and `shared`):

### Build the Image
```bash
docker build -f backend/Dockerfile -t doer-os-backend .
```

### Run the Container
```bash
docker run -d \
  -p 4000:4000 \
  --name doer-backend \
  --env-file .env \
  doer-os-backend
```

---

## 2. Environment Variables & Configurations

Create a secure `.env` file for production. The backend requires the following configuration properties:

| Environment Variable | Description / Recommended Value | Security Tier |
| :--- | :--- | :--- |
| `PORT` | Local container port (Default: `4000`). | Non-sensitive |
| `NODE_ENV` | Run context (Set to `production`). | Non-sensitive |
| `DATABASE_URL` | PostgreSQL connection string with pgvector enabled. | Sensitive (P0) |
| `JWT_SECRET` | Secret key used for signing session tokens. | Sensitive (P0) |
| `CORS_ORIGINS` | Comma-separated list of allowed origins. | Semi-sensitive |
| `QWEN_API_KEY` | Alibaba Cloud Model Studio key for the primary Qwen provider. | Sensitive (P0) |
| `QWEN_BASE_URL` | Qwen Model Studio workspace OpenAI-compatible endpoint. | Non-sensitive |
| `QWEN_MODEL` | Primary Qwen model (default: `qwen3.7-plus`). | Non-sensitive |
| `DEEPSEEK_API_KEY` | DeepSeek fallback provider key. | Sensitive (P0) |
| `GEMINI_API_KEY` | Gemini fallback provider key. | Sensitive (P0) |

AI provider credentials belong only on the backend. Never configure provider keys as
`VITE_*` variables because Vite exposes those values to browser bundles.

---

## 3. Secret Management Strategy

> [!WARNING]
> Never store sensitive credentials (e.g., API Keys, Database Passwords, JWT keys) in repository files or environment definitions.

### Recommended Providers
1. **Google Cloud Run**: Bind secrets directly from **Secret Manager** to container environment variables.
2. **AWS ECS**: Inject secrets from **AWS Systems Manager Parameter Store** or **Secrets Manager** using container definitions.
3. **Vercel / Netlify**: Configure environment values directly inside the service dashboard (marked as encrypted).

---

## 4. Rollback Procedures

### Container Deployments (GCP Cloud Run / AWS ECS)
If post-deployment health checks fail or live errors spike:
1. **Immediate Action**: Run the CLI fallback command to direct traffic back to the last known stable tag hash.
   - *GCP Cloud Run example*:
     ```bash
     gcloud run services update-traffic doer-backend-service --to-revisions=STABLE_REVISION_HASH=100
     ```
2. **Tag Promotion**: Promote the previous verified image revision in your container registry.
3. **Post-Mortem**: Inspect container logs using your log aggregator before attempting a patch release.

### Frontend Static Deployments (Firebase / GitHub Pages)
- *Firebase Hosting*: Rollback instantly using the Firebase CLI or console:
  ```bash
  firebase hosting:clone doerweb:previous-version-id doerweb:live
  ```

---

## 5. Production Monitoring & Alerts

To guarantee target voice latencies (<450ms) and operational availability, set up the following monitoring metrics:

### Core Log Exporter (Winston)
All system events and execution errors output as formatted JSON strings containing:
- `timestamp`: UTC execution time.
- `session_id`: User session.
- `latency_ms`: Duration of reasoning loop or voice forwarding.
- `provider`: Active AI adapter model (OpenAI, Gemini, Ollama, etc.).

### Prometheus Metrics to Instrument
- `doer_voice_latency_seconds`: Measures mean voice turn-taking duration.
- `doer_agent_routing_errors_total`: Tracks failed intent classifications.
- `doer_crdt_sync_conflicts_total`: Counts occurrences of concurrent state merges.

### Alerts Configurations
Set up automatic PagerDuty or Slack notifications if:
- API Gateway latency exceeds **2.5 seconds** for more than 5 consecutive requests.
- Endpoint HTTP `5xx` error rates exceed **1%** of traffic.
- pgvector Database pool client connection wait time exceeds **100ms**.
