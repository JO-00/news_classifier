.PHONY: help setup run cron test clean check-node

# Colors for output
GREEN := \033[0;32m
BLUE := \033[0;34m
YELLOW := \033[1;33m
RED := \033[0;31m
NC := \033[0m # No Color

# Minimum Node.js version required
MIN_NODE_VERSION := 20

# Check Node.js version
NODE_VERSION := $(shell node -v 2>/dev/null | sed 's/v//' | cut -d '.' -f 1)

check-node:
	@if [ -z "$(NODE_VERSION)" ]; then \
		echo "$(RED)❌ Node.js not found!$(NC)"; \
		echo "$(YELLOW)Please install Node.js 20 or higher:$(NC)"; \
		echo "  https://nodejs.org/en/download/"; \
		echo "  Or use nvm: nvm install 22 && nvm use 22"; \
		exit 1; \
	fi
	@if [ "$(NODE_VERSION)" -lt $(MIN_NODE_VERSION) ]; then \
		echo "$(RED)❌ Node.js version $(NODE_VERSION) is too old!$(NC)"; \
		echo "$(YELLOW)Current: $(shell node -v)$(NC)"; \
		echo "$(YELLOW)Required: Node.js 20 or higher$(NC)"; \
		echo ""; \
		echo "$(BLUE)To upgrade:$(NC)"; \
		echo "  Ubuntu/WSL: curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs"; \
		echo "  nvm: nvm install 22 && nvm use 22"; \
		echo "  Windows: https://nodejs.org/en/download/"; \
		exit 1; \
	fi
	@echo "$(GREEN)✅ Node.js version $(shell node -v) is compatible$(NC)"

help:
	@echo "$(BLUE)📚 Available commands:$(NC)"
	@echo ""
	@echo "  $(GREEN)make setup$(NC)     - Install dependencies (system-wide)"
	@echo "  $(GREEN)make run$(NC)       - Start FastAPI backend + React frontend"
	@echo "  $(GREEN)make cron$(NC)      - Set up daily reclustering cron job (2:00 AM)"
	@echo "  $(GREEN)make test$(NC)      - Run reclustering manually (test)"
	@echo "  $(GREEN)make clean$(NC)     - Clean log files"
	@echo "  $(GREEN)make help$(NC)      - Show this help message"

setup: check-node
	@echo "$(BLUE)🔧 Installing dependencies...$(NC)"
	@pip install --upgrade pip --break-system-packages
	@pip install -r requirements.txt --break-system-packages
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
	@echo "$(YELLOW)🌐 Backend: http://localhost:8000$(NC)"
	@echo "$(YELLOW)🎨 Frontend: http://localhost:5173$(NC)"
	@echo "$(YELLOW)📚 API Docs: http://localhost:8000/docs$(NC)"
	@echo "$(RED)Press Ctrl+C to stop both servers$(NC)"
	@echo ""
	@trap 'kill 0' EXIT; \
	uvicorn server:app --host 0.0.0.0 --port 8000 --reload & \
	cd dashboard && npm run dev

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

# Default target
default: help