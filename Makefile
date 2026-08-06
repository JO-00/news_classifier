.PHONY: help setup run cron test clean check-node reset-db stop

# Colors for output
GREEN := \033[0;32m
BLUE := \033[0;34m
YELLOW := \033[1;33m
RED := \033[0;31m
NC := \033[0m

# Minimum Node.js version required
MIN_NODE_VERSION := 20

# Check Node.js version
NODE_VERSION := $(shell node -v 2>/dev/null | sed 's/v//' | cut -d '.' -f 1)
export CUDA_VISIBLE_DEVICES=""

check-node:
	@if ! command -v node >/dev/null 2>&1; then \
		echo "$(RED)❌ Node.js not found!$(NC)"; \
		echo "$(YELLOW)Please install Node.js 20 or higher:$(NC)"; \
		echo "  https://nodejs.org/"; \
		echo "  Or: $(GREEN)curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -$(NC)"; \
		echo "  And: $(GREEN)sudo apt-get install -y nodejs$(NC)"; \
		echo "Then : $(GREEN) sudo apt install -y npm $(NC)"; \
		exit 1; \
	fi
	@if [ "$(NODE_VERSION)" -lt $(MIN_NODE_VERSION) ]; then \
		echo "$(RED)❌ Node.js version too old!$(NC)"; \
		echo "$(YELLOW)Current: $(shell node -v)$(NC)"; \
		echo "$(YELLOW)Required: Node.js 20+$(NC)"; \
		exit 1; \
	fi
	@echo "$(GREEN)✅ Node.js version $(shell node -v) is compatible$(NC)"


help:
	@echo "$(BLUE)📚 Available commands:$(NC)"
	@echo ""
	@echo "  $(GREEN)make setup$(NC)      - Install dependencies"
	@echo "  $(GREEN)make run$(NC)        - Start DB, RabbitMQ, backend, scraper and frontend"
	@echo "  $(GREEN)make cron$(NC)       - Setup daily reclustering cron job"
	@echo "  $(GREEN)make test$(NC)       - Run reclustering manually"
	@echo "  $(GREEN)make clean$(NC)      - Clean log files"
	@echo "  $(GREEN)make reset-db$(NC)   - Remove database volume"
	@echo "  $(GREEN)make stop$(NC)       - Stop containers"
	@echo ""


setup: check-node
	@echo "$(BLUE)🔧 Installing dependencies...$(NC)"
	@pip install --upgrade pip || pip install --upgrade pip --break-system-packages
	@echo "$(YELLOW)📦 Installing TypeScript runtime (tsx)...$(NC)"
	@cd ScrapingService && \
		( [ -f package.json ] || npm init -y > /dev/null 2>&1 ) && \
		npm install tsx typescript @types/node
	@pip install -r requirements.txt || pip install -r requirements.txt --break-system-packages
	@echo "$(YELLOW)📁 Creating directories...$(NC)"
	@mkdir -p logs load_cache articles dashboard/node_modules
	@echo "$(YELLOW)📦 Installing frontend dependencies...$(NC)"
	@cd dashboard && npm install
	@echo "$(GREEN)✅ Setup complete!$(NC)"
	@echo ""
	@echo "$(BLUE)📝 Next steps:$(NC)"
	@echo "  - Run: $(GREEN)make run$(NC)"
	@echo "  - Or set up cron: $(GREEN)make cron$(NC)"


run: check-node
	@echo "$(BLUE)🚀 Starting servers...$(NC)"
	@echo "$(YELLOW)📦 POSTGRES DB : localhost:5432$(NC)"
	@echo "$(YELLOW)🐰 RABBITMQ : localhost:5672$(NC)"
	@echo "$(YELLOW)🌐 Backend: localhost:8000$(NC)"
	@echo "$(YELLOW)⛏️ Scraper$(NC)"
	@echo "$(YELLOW)🎨 Frontend: localhost:5173$(NC)"
	@echo "$(YELLOW)📚 API Docs: localhost:8000/docs$(NC)"
	@echo ""

	@echo "$(BLUE)🐰 Starting RabbitMQ...$(NC)"
	@docker rm -f rabbit_cont 2>/dev/null || true
	@docker run \
		-p 5672:5672 \
		-p 15672:15672 \
		-d \
		--name rabbit_cont \
		rabbitmq:3-management

	@echo "$(YELLOW)⏳ Initializing RabbitMQ process...$(NC)"
	@sleep 3
	@echo "$(YELLOW)⏳ Waiting for RabbitMQ to complete boot...$(NC)"
	docker exec rabbit_cont rabbitmqctl await_startup --timeout 30
	@echo "$(GREEN)✅ RabbitMQ ready!$(NC)"

	@echo "$(BLUE)📦 Starting PostgreSQL...$(NC)"
	@docker rm -f postgres_container 2>/dev/null || true
	@docker run \
		-p 5432:5432 \
		--name postgres_container \
		-e POSTGRES_USER=user \
		-e POSTGRES_PASSWORD=password \
		-e POSTGRES_DB=scraping \
		-d \
		-v ./create.sql:/docker-entrypoint-initdb.d/create.sql \
		-v pgdata:/var/lib/postgresql/data \
		postgres:16-alpine

	@echo "$(GREEN)✅ PostgreSQL started!$(NC)"

	@echo "$(BLUE)🌐 Starting backend...$(NC)"
	@uvicorn server:app --host 0.0.0.0 --port 8000 --reload &

	@echo "$(BLUE)🎨 Starting frontend...$(NC)"
	@cd dashboard && npm run dev &

	@echo "$(BLUE)⛏️ Starting scraper service...$(NC)"
	@cd ScrapingService && sh -c "npx tsx ./consumer.ts >> ../logs/scraper.log 2>&1" &
	@echo ""
	@echo "$(GREEN)✅ All services started!$(NC)"
	@trap 'echo "\n$(YELLOW)🛑 Stopping services...$(NC)"; \
		docker stop rabbit_cont postgres_container 2>/dev/null || true; \
		docker rm rabbit_cont postgres_container 2>/dev/null || true; \
		pkill -9 -f "uvicorn" || true; \
		pkill -9 -f "vite" || true; \
		pkill -9 -f "npm run dev" || true; \
		pkill -9 -f "tsx.*consumer" || true; \
		pkill -9 -f "python.*server" || true; \
		kill -9 $$(lsof -ti :8000) 2>/dev/null || true; \
		kill -9 $$(lsof -ti :5173) 2>/dev/null || true; \
		echo "$(GREEN)✅ All services stopped!$(NC)"; \
		exit 0;' INT TERM; \
		while true; do sleep 1; done







cron:
	@echo "$(BLUE)🕐 Setting up cron job...$(NC)"
	@python scripts/setup_cron.py


test:
	@echo "$(BLUE)🧪 Testing reclustering script...$(NC)"
	@python scripts/recluster_cron.py


clean:
	@echo "$(BLUE)🧹 Cleaning log files...$(NC)"
	@rm -rf logs/*.log
	@echo "$(GREEN)✅ Cleaned!$(NC)"


reset-db:
	@echo "$(RED)⚠️ Removing PostgreSQL data...$(NC)"
	@docker rm -f postgres_container 2>/dev/null || true
	@docker volume rm pgdata 2>/dev/null || true
	@echo "$(GREEN)✅ Database reset complete$(NC)"


stop:
	@echo "$(BLUE)🛑 Stopping containers...$(NC)"
	@docker rm -f rabbit_cont postgres_container 2>/dev/null || true
	@echo "$(GREEN)✅ Containers stopped$(NC)"


default: help