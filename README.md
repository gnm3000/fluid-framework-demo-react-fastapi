# CRDT — Real-time Collaborative Product Editor

Real-time collaboration demo using **Fluid Framework** for CRDT-based sync, **React + TypeScript** frontend, and a **FastAPI** backend.


## Demo



https://github.com/user-attachments/assets/0694b9e6-95e8-43a5-bca2-dcef51a97799




## Stack

| Layer | Tech |
|---|---|
| Real-time sync | Fluid Framework v2 (SharedMap) |
| Relay server | Tinylicious (local) |
| Frontend | React 18 + TypeScript + Vite + TanStack Router/Query |
| Backend | FastAPI + Python 3.12 (uv) |
| Styling | Tailwind CSS |

## Getting started

### Option A — Docker Compose (recommended)

```bash
# First run (builds images)
make dev-build

# Subsequent runs
make dev
```

Services:

| Service | URL |
|---|---|
| Frontend | http://localhost:5184 |
| Backend API | http://localhost:8076 |
| Tinylicious relay | http://localhost:7070 |

### Option B — Local processes

**Requirements:** Node 20+, Python 3.12, [uv](https://docs.astral.sh/uv/)

```bash
# Terminal 1 — Fluid relay
docker compose up tinylicious

# Terminal 2 — Backend
make run-backend

# Terminal 3 — Frontend
make run-frontend
```

## Environment variables

Copy the example files before running locally:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

**`backend/.env`**

```env
PORT=8076
FLUID_TENANT_ID=project-local
FLUID_TENANT_KEY=dev-super-secret-fluid-key-change-in-prod
```

**`frontend/.env`**

```env
VITE_API_URL=http://localhost:8076
VITE_FLUID_RELAY_URL=http://localhost:7070
```

## How collaboration works

1. The first user to open a product page creates a Fluid container and registers its ID with the backend.
2. Subsequent users fetch the container ID from the backend and join the same container.
3. All edits are synced in real-time via `SharedMap` operations — no polling, no websocket code.
4. Presence (who is editing which field) is tracked in a second `SharedMap` and cleaned up automatically when a user disconnects.

## Makefile commands

```
make dev          # docker compose up
make dev-build    # docker compose up --build
make down         # docker compose down
make logs         # docker compose logs -f
make build        # docker compose build
make run-backend  # local uvicorn (no Docker)
make run-frontend # local npm run dev (no Docker)
```

## Project structure

```
├── backend/          FastAPI app (products REST, Fluid token provider, container registry)
├── frontend/
│   └── src/
│       ├── hooks/useFluidProduct.ts   Fluid Framework integration hook
│       └── routes/
│           ├── Dashboard.tsx          Product listing
│           └── ProductView.tsx        Collaborative editor
├── docker-compose.yml
├── tinylicious.Dockerfile
└── Makefile
```

## Notes

- `_fluid_containers` (container ID registry) is **in-memory** — restarting the backend loses all registrations. For production, persist to a database.
- `InsecureTokenProvider` is used for local development only. Replace with a signed JWT provider before deploying.
