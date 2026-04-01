# 🏥 CliniAI — Autonomous Healthcare Ecosystem

Welcome to **CliniAI**, a comprehensive, multi-service platform for autonomous healthcare operations. CliniAI features a multi-agent AI ecosystem, a patient-facing clinical frontend, an API gateway, a robust clinical backend, and stable database management.

## 🏗️ System Architecture & Services

The application is structured into several fully-decoupled, modular services:

### 1. 🤖 `ai-service/`
The core AI orchestration layer featuring specialized micro-agents handling distinct tasks like EHR analysis, scheduling, patient triage, and LLM-based responses. It heavily utilizes local AI models for privacy-conscious intelligence. See `ai-service/README.md` for AI setup protocols.

### 2. 🌐 `api-gateway/`
Central entry point for all client requests. It intelligently routes traffic, handles cross-cutting concerns like rate-limiting, and seamlessly bridges the frontend client to the backend and AI services. See `api-gateway/README.md` for gateway configuration.

### 3. ⚙️ `backend/`
A sophisticated clinical backend serving as the central nervous system of CliniAI. This layer processes clinical data validation, business logic execution, user authentication, and coordinates deeply with the database and AI-bus components. See `backend/README.md` for its environment constraints.

### 4. 🗄️ `database/`
Houses the data models, migration scripts, and persistent storage configuration essential to storing sensitive patient history and healthcare administrative data safely. See `database/README.md` for schemas.

### 5. 💻 `frontend/`
A modern, responsive web application serving as the portal interface. It provides two main portals:
- **Patient Portal**: For booking appointments, reviewing prescriptions, and interacting with the AI virtual assistant.
- **Doctor Dashboard**: A secure portal for clinical staff to monitor patient analytics, EHR summaries, and manage practice settings.
See `frontend/README.md` for React/Vite compilation commands.

---

## 🚀 Getting Started

To spin up the CliniAI project locally, follow the instructions located within each service directory.

### Prerequisites
- Node.js (v18+)
- Python 3.9+
- Database Runtime (PostgreSQL/MongoDB depending on config)
- Git

### Quick Start Overview
1. **Frontend**: Navigate to `frontend/`, run `npm install` and `npm run dev`.
2. **Backend**: Navigate to `backend/`, initialize the python virtual environment, and run the backend server.
3. **AI Service**: Navigate to `ai-service/`, install tensor/model dependencies, and run the orchestration script (`./start_all_agents.sh`).
4. **API Gateway**: Run via `npm` or `docker` config in `api-gateway/`.

*For detailed instructions on setting up environment variables, database configuration, or specific AI agent setup, please consult the respective `README.md` files nested in each directory.*

---

## 🤝 Contribution Guidelines
When contributing to CliniAI:
1. Ensure you work within the respective microservice.
2. Follow standard PR reviews and use the standard branching practices.
3. Keep AI models out of tracking (ensure `.gitignore` rules apply, they will exclude `*.pt`, `model_cache/`, etc.). 

**Maintainer Note:** Ensure `venv` and `node_modules` folders are never checked into version control. If a new dependency is added, only push `requirements.txt` or `package.json`.
