# Deployment strategy

## Frontend

- Next.js on Vercel or containerized Node runtime
- Edge caching for static assets
- route-level lazy loading for heavy WebGL surfaces

## API

- Express API in a separate container
- workers deployed independently for trend refresh and assistant jobs
- Redis used for cache, queues, and temporary widget event fan-out

## Data

- PostgreSQL for durable relational state
- Redis for hot data and orchestration
- object storage for media, scene textures, and voice artifacts

## Rollout

1. deploy prototype shell
2. deploy session gateway
3. add trend ingestion worker
4. enable AI personalization
5. turn on live widget orchestration behind flags
