.PHONY: run-frontend run-backend dev down logs build

# ── Local dev (outside Docker, uses .venv + npm) ──────────────────────────────

run-backend:
	cd backend && .venv/bin/uvicorn main:app --reload --host 0.0.0.0 --port 8076

run-frontend:
	cd frontend && npm run dev

# ── Docker Compose ─────────────────────────────────────────────────────────────

dev:
	docker compose up

dev-build:
	docker compose up --build

down:
	docker compose down

logs:
	docker compose logs -f

build:
	docker compose build
