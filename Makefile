.PHONY: db-up db-down migrate seed api test lint typecheck check

BACKEND = cd backend && uv run

db-up:
	docker compose up -d --wait db

db-down:
	docker compose down

migrate: db-up
	$(BACKEND) alembic upgrade head

seed: migrate
	$(BACKEND) python -m noshow_api.seed

api: migrate
	cd backend && APP_NOW=2026-12-16T12:00:00-03:00 DEMO_MODE=true uv run uvicorn noshow_api.main:app --reload --port 8000

test: db-up
	$(BACKEND) pytest

lint:
	cd backend && uv run ruff check . && uv run ruff format --check .

typecheck:
	$(BACKEND) mypy src

check: lint typecheck test
