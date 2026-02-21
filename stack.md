# 🛠 Recommended Technology Stack

Based on the project requirements for a research-grade GitHub scraper and dataset curator, this stack prioritizes **Python's ecosystem strength** for data/ML tasks while leveraging **Next.js** for a high-quality, interactive user interface.

## 🟢 Backend: The Core Engine (Python)
Python is the non-negotiable choice here due to its dominance in data engineering, ML pipelines, and file system manipulation.

- **Language:** Python 3.11+ (Strong typing support)
- **Web Framework:** **FastAPI**
    - *Why:* Native async support (crucial for I/O bound scraping), auto-generated OpenAPI docs, extremely fast.
    - *Role:* Exposes endpoints to trigger jobs, stream status, and serve dataset metadata.
- **Task Management (Simplified):** **FastAPI BackgroundTasks** (initially)
    - *Why:* Allows running scrape jobs asynchronously without the complexity of Redis/Celery for handling the MVP.
- **GitHub Interaction:**
    - **PyGithub**: For robust, typed interaction with GitHub API (searching, metadata).
    - **Httpx**: For async HTTP requests where raw speed is needed.
- **Git Operations:** **GitPython** or `subprocess`
    - *Why:* Wrapper around system `git` binary for efficient shallow cloning (`--depth 1`).
- **Data Processing:**
    - **Pandas** (optional, mostly for stats).
    - **Orjson**: Ultra-fast JSON parsing/serialization.
- **Database (Metadata):** **SQLite** (via **SQLAlchemy** + **Alembic**)
    - *Why:* Zero-configuration, file-based, perfect for single-user research tools. easy to migrate to PostgreSQL later.

## 🔵 Frontend: The Dashboard (Next.js)
To achieve the "premium" and "interactive" feel requested, we use the modern React stack.

- **Framework:** **Next.js 14+ (App Router)**
    - *Why:* Server Components for efficient data fetching, straightforward routing, and industry standard for modern React apps.
- **Styling:** **Tailwind CSS**
    - *Why:* Utility-first, rapid UI development, easy to implement "premium" dark mode designs.
- **Component Library:** **Shadcn/UI** (built on Radix UI)
    - *Why:* Accessible, copy-paste components, highly customizable, looks professional out of the box.
- **State Management:** **Zustand**
    - *Why:* Minimalist global state for tracking active job statuses without the boilerplate of Redux.
- **Data Fetching:** **TanStack Query (React Query)**
    - *Why:* Auto-polling, caching, and state synchronization with the backend API.
- **Icons:** **Lucide React**

## 📂 Data Storage & Output
- **Raw Data:** Local filesystem (organized by `dataset_id/repo_name`).
- **Datasets:** JSONL (JSON Lines) and Parquet.
    - *Why:* Standard formats for LLM training (HuggingFace datasets compatible).

## 🚀 DevOps & Environment
- **Package Management:**
    - Python: **Poetry** or `pip` with `requirements.txt`.
    - Node: **npm** or `pnpm`.
- **Linting/Formatting:**
    - Python: `ruff` (extremely fast linter/formatter).
    - JS: `eslint` + `prettier`.
