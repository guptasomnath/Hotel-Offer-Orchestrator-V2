# Hotel Offer Orchestrator

Fetches hotel offers from two mock suppliers, removes duplicates (keeping the cheapest offer per hotel), saves the result in Redis and lets you filter by price.

**Stack:** Node.js (TypeScript), Express, Temporal, Redis, Docker Compose

## How it works

```
GET /api/hotels?city=delhi
        │
        ▼
Temporal workflow (hotelOffersWorkflow)
  1. Call Supplier A and Supplier B in parallel (activities)
  2. De-duplicate by hotel name, keep the cheaper price
  3. Save the list in Redis (sorted set, score = price)
        │
        ▼
Read from Redis with ZRANGEBYSCORE minPrice maxPrice → response
```

If one supplier is down, the workflow continues with the other supplier. If both are down, the API returns `502`.

## Project structure

```
src/
  index.ts        Express server, API routes, starts the Temporal worker
  workflows.ts    Temporal workflow (parallel calls + de-duplication)
  activities.ts   Temporal activities (call a supplier, save to Redis)
  suppliers.ts    Mock Supplier A / B endpoints and data
  redis.ts        Redis client, save hotels, filter by price
  types.ts        Shared types
```

## Run with Docker (recommended)

Requirements: Docker and Docker Compose.

```bash
docker compose up --build
```

This starts:

| Service     | URL                    |
| ----------- | ---------------------- |
| API         | http://localhost:3000  |
| Temporal UI | http://localhost:8233  |
| Redis       | localhost:6379         |

The app may restart once or twice on first start while Temporal is starting. That is expected.

Stop everything:

```bash
docker compose down
```

## Run locally (without Docker for the app)

Requirements: Node.js 22+.

```bash
docker compose up -d redis temporal   # start Redis and Temporal only
npm install
npm run dev
```

Environment variables (all optional):

| Variable            | Default                  |
| ------------------- | ------------------------ |
| `PORT`              | `3000`                   |
| `REDIS_URL`         | `redis://localhost:6379` |
| `TEMPORAL_ADDRESS`  | `localhost:7233`         |
| `SUPPLIER_BASE_URL` | `http://localhost:3000`  |

## API

### `GET /api/hotels?city=delhi`

```json
[
  { "name": "Lemon Tree", "price": 3200, "supplier": "Supplier A", "commissionPct": 8 },
  { "name": "Holtin", "price": 5340, "supplier": "Supplier B", "commissionPct": 20 },
  { "name": "Radison", "price": 5900, "supplier": "Supplier A", "commissionPct": 13 }
]
```

### `GET /api/hotels?city=delhi&minPrice=3000&maxPrice=6000`

Same as above, but only hotels within the price range. The filtering is done in Redis. `minPrice` and `maxPrice` are each optional.

### `GET /health`

```json
{ "status": "ok", "supplierA": "up", "supplierB": "up", "redis": "up" }
```

Returns `503` with `"status": "degraded"` if a supplier or Redis is down.

### Mock suppliers

- `GET /supplierA/hotels?city=delhi`
- `GET /supplierB/hotels?city=delhi`
- `POST /supplierA/toggle` and `POST /supplierB/toggle` switch a supplier down or up, to simulate an outage.

Available cities in the mock data: `delhi`, `mumbai`. Any other city returns `[]`.

## Postman

Import `postman_collection.json` into Postman. It includes:

- Delhi with overlapping hotels
- Delhi with a price filter
- A city with no results
- Supplier A down (toggle, fetch, toggle back)
- Health check

## How this was built

The coding part of this project was done with **Claude Code** using **Claude Opus 5.5 (High effort)**, under my guidance.

It is not perfect, but it can be improved with time, for example:

- Arranging the files into a clearer folder structure (routes, services, workflows, etc.)
- Adding an input validator like [Zod](https://zod.dev) for query params and supplier responses
- Other approaches, like more tests, better error handling and logging
