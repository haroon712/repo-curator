# 🚀 RepoCurator

**RepoCurator** is a research-grade GitHub scraper and dataset curator designed to find, clone, and process repositories into high-quality datasets for LLM training and software research.

Originally conceived as a Python FastAPI backend and Next.js frontend, the project has been migrated to a **Unified Next.js and TypeScript architecture** to provide a seamless, high-performance control panel and processing engine in a single codebase.

## ✨ Features

-   **Deep Search:** Leverages GitHub API to find repositories based on complex queries.
-   **Efficient Cloning:** Uses shallow cloning (`--depth 1`) via Node.js child processes to minimize disk usage and bandwidth.
-   **Smart Cleaning:** Automatically filters files by extension and content, excluding noise like `node_modules` or build artifacts.
-   **Structured Output:** Aggregates processed data into `JSONL` and formats ready for HuggingFace or local analysis.
-   **Premium Dashboard:** A modern, interactive UI built with Next.js and Shadcn/UI to manage scraping jobs in real-time.

---

## 🛠️ Technology Stack

RepoCurator now uses a modern fullstack JavaScript/TypeScript approach:

-   **Framework:** [Next.js 14+](https://nextjs.org/) (App Router)
-   **Language:** TypeScript
-   **Database & Auth:** [Supabase](https://supabase.com/)
-   **Styling:** Tailwind CSS & Shadcn/UI
-   **State Management:** Zustand & TanStack Query (React Query)
-   **Git Operations:** Node.js Child Processes (`git clone --depth 1`)

---

## 📂 Project Structure

```text
├── frontend/                 # Main Next.js Fullstack Application
│   ├── app/                  # Next.js App Router (Pages and API Routes)
│   ├── components/           # Reusable UI (Zinc or GitHub-inspired)
│   ├── utils/                # Supabase helpers and Engine Processing Logic
│   └── public/               # Static assets and Exports
├── implementation_plan.md    # Legacy Python development phases
├── plan.md                   # Core research objectives and methodology
├── stack.md                  # Legacy technology stack details
└── README.md                 # This file
```

---

## 🚀 Getting Started

### 1. Prerequisites
- Node.js 18+
- pnpm or npm
- GitHub Personal Access Token (for API access)
- [Supabase](https://supabase.com/) Project (for Database & Authentication)

### 2. Setup

First, navigate to the frontend directory:
```bash
cd frontend
pnpm install  # or npm install
```

### 3. Configuration

Create a `.env.local` file in the `frontend` directory based on `.env.example`:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role
GITHUB_TOKEN=your_github_token_here
JOB_WORKSPACE_DIR=.job-workspace
```

### 4. Running the Dev Server

Start the application:
```bash
npm run dev
```

The application will be available at [http://localhost:3000](http://localhost:3000).

---

## 📄 License
This project is licensed under the MIT License.
