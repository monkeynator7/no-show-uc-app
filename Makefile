.PHONY: db-up db-down migrate seed test lint typecheck check

BACKEND = cd backend && uv run

db-up:
	docker compose up -d --wait db

db-down:
	docker compose down

migrate: db-up
	$(BACKEND) alembic upgrade head

seed: migrate
	$(BACKEND) python -m noshow_api.seed

test: db-up
	$(BACKEND) pytest

lint:
	cd backend && uv run ruff check . && uv run ruff format --check .

typecheck:
	$(BACKEND) mypy src

check: lint typecheck test
