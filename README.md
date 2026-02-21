# 🚀 RepoCurator

**RepoCurator** is a research-grade GitHub scraper and dataset curator designed to find, clone, and process repositories into high-quality datasets for LLM training and software research.

## ✨ Features

-   **Deep Search:** Leverages GitHub API to find repositories based on complex queries.
-   **Efficient Cloning:** Uses shallow cloning (`--depth 1`) to minimize disk usage and bandwidth.
-   **Smart Cleaning:** Automatically filters files by extension and content, excluding noise like `node_modules` or build artifacts.
-   **Structured Output:** Aggregates processed data into `JSONL` and `Parquet` formats, ready for HuggingFace or local analysis.
-   **Premium Dashboard:** A modern, interactive UI built with Next.js and Shadcn/UI to manage scraping jobs in real-time.

---

## 🛠️ Technology Stack

### Backend (The Engine)
-   **Language:** Python 3.11+
-   **Framework:** [FastAPI](https://fastapi.tiangolo.com/)
-   **Git Operations:** GitPython / Subprocess
-   **API Interaction:** PyGithub & Httpx
-   **Database:** SQLite (SQLAlchemy + Alembic)

### Frontend (The Control Panel)
-   **Framework:** [Next.js 14+](https://nextjs.org/) (App Router)
-   **Styling:** Tailwind CSS & Shadcn/UI
-   **State Management:** Zustand & TanStack Query
-   **Icons:** Lucide React

---

## 📂 Project Structure

```text
├── backend/            # Python FastAPI backend
├── frontend/           # Next.js frontend
├── implementation_plan.md # Detailed dev roadmap
├── stack.md            # Technology stack details
└── plan.md             # Initial project brainstorming
```

---

## 🚀 Getting Started

### 1. Prerequisite
- Python 3.11+
- Node.js 18+
- pnpm or npm
- GitHub Personal Access Token (for API access)

### 2. Backend Setup
```bash
cd backend
python -m venv venv
source venv/bin/activate  # Or `venv\Scripts\activate` on Windows
pip install -r requirements.txt
uvicorn main:app --reload
```

### 3. Frontend Setup
```bash
cd frontend
pnpm install  # or `npm install`
npm run dev
```

---

## 📝 Configuration
Create a `.env` file in the `backend` directory with the following:
```env
GITHUB_TOKEN=your_github_token_here
OUTPUT_DIR=./data
```

## 📄 License
This project is licensed under the MIT License.
