.DEFAULT_GOAL := help

NPM ?= npm
COMPOSE ?= docker compose

TEST_COMPOSE := compose.test.yml
TEST_DATABASE_URL := postgresql://test:test@localhost:5434/transcendence_test?schema=public

# Setup and application targets
.PHONY: help install dev dev-db build preview clean clean-deps

# Code quality targets
.PHONY: lint check check-watch format-check format

# Test and verification targets
.PHONY: test test-integration test-watch test-e2e test-all verify test-e2e-verify

# Compose and database targets
.PHONY: load-test compose-up compose-down compose-logs db-migrate prisma-generate

help: ## List available commands
	@awk 'BEGIN {FS = ":.*##"} /^[a-zA-Z0-9_-]+:.*##/ {printf "  make %-16s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install dependencies from package-lock.json and generate Prisma Client
	$(NPM) ci
	npx prisma generate

dev: dev-db ## Prepare test database and start Vite development server
	DATABASE_URL='$(TEST_DATABASE_URL)' $(NPM) run dev

dev-db: ## Start test PostgreSQL and apply pending migrations
	$(COMPOSE) -f $(TEST_COMPOSE) up -d --wait postgres-test
	DATABASE_URL='$(TEST_DATABASE_URL)' npx prisma migrate deploy

build: ## Build the production SSR application
	$(NPM) run build

preview: ## Preview the production build
	$(NPM) run preview

lint: ## Run ESLint
	$(NPM) run lint

check: ## Run Svelte and TypeScript checks
	$(NPM) run check
	$(NPM) run check:e2e

format-check: ## Check formatting with Prettier
	$(NPM) run format:check

format: ## Run prettier formater
	$(NPM) run format

check-watch: ## Run Svelte and TypeScript checks in watch mode
	$(NPM) run check:watch

test: ## Run the test suite once
	$(NPM) test

test-watch: ## Run Vitest in watch mode
	$(NPM) exec vitest

test-integration: ## Run integration tests with a temporary PostgreSQL database
	$(NPM) run test:integration

test-e2e: ## Run end-to-end tests
	$(NPM) run test:e2e

test-all: test test-integration test-e2e ## Run all automated tests

verify: format-check lint check test test-integration test-e2e-verify ## Run all quality checks, tests, and production build

clean: ## Remove generated build and framework output
	rm -rf .svelte-kit build .output .vercel .netlify .wrangler

clean-deps: ## Remove installed npm dependencies
	rm -rf node_modules

load-test: ## Run the load test against a separate Docker stack
	./scripts/load-test.sh

compose-up: ## Build and start app, Nginx, and PostgreSQL
	$(COMPOSE) up --build -d --wait

compose-down: ## Stop Compose services without deleting database data
	$(COMPOSE) down

compose-logs: ## Follow Compose service logs
	$(COMPOSE) logs -f

db-migrate: ## Create and apply a development migration (usage: make db-migrate name=migration_name [create-only=1])
	@if [ -z "$(name)" ]; then \
		echo "Usage: make db-migrate name=migration_name [create-only=1]"; \
		exit 1; \
	fi
	$(COMPOSE) --profile tools run \
		--build \
		--rm \
		--user "$$(id -u):$$(id -g)" \
		-v "$(CURDIR)/prisma:/app/prisma" \
		-v "$(CURDIR)/src/lib/server/generated/prisma:/app/src/lib/server/generated/prisma" \
		--entrypoint npx \
		db-tools prisma migrate dev --name "$(name)" $(if $(filter 1,$(create-only)),--create-only,)

prisma-generate: ## Generate Prisma Client
	npx svelte-kit sync
	npx prisma generate

test-e2e-verify: build ## Run E2E tests using the existing production build
	SKIP_BUILD=1 $(NPM) run test:e2e
