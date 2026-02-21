# 🗺️ RepoCurator Implementation Plan

This plan breaks down the development of RepoCurator into distinct, manageable phases. It focuses on getting the core "Engine" (Python) running first, then building the "Control Panel" (Next.js) to interact with it.

> **Note:** We are skipping Redis/Celery for now. Background tasks will be handled via FastAPI's `BackgroundTasks` for simplicity in the MVP.

---

## 🏗️ Phase 1: Project Skeleton & Environment Setup
**Goal:** Initialize the monorepo structure and set up development environments for both backend and frontend.

1.  **Directory Structure Validation**
    - Create `backend/` and `frontend/` directories at the root.
    - Set up `.gitignore` properly (ignoring `venv`, `node_modules`, `__pycache__`, `.env`).

2.  **Backend Setup (Python)**
    - Initialize Python virtual environment.
    - Install core dependencies: `fastapi`, `uvicorn`, `gitpython`, `pygithub`, `pydantic`, `pydantic-settings`, `httpx`.
    - Create `requirements.txt`.

3.  **Frontend Setup (Next.js)**
    - Initialize Next.js app: `npx create-next-app@latest frontend`.
    - Configure Tailwind CSS.
    - Install UI dependencies: `lucide-react`, `clsx`, `tailwind-merge`.

---

## ⚙️ Phase 2: Backend Core - The Data Engine
**Goal:** Build the logic to actually find, clone, and clean repositories. This is the "brain" of the operation.

4.  **Configuration Module**
    - Create `settings.py` using Pydantic BaseSettings.
    - Handle `GITHUB_TOKEN`, `OUTPUT_DIR`, `TEMP_DIR` environment variables.

5.  **GitHub Service**
    - Implement `GitHubClient` class.
    - Add `search_repositories(query: str, limit: int)` method.
    - *Validation:* Ensure it returns a list of valid clone URLs and metadata.

6.  **Cloning Interface**
    - Implement `RepoCloner` class.
    - Use `git clone --depth 1` functionality.
    - Implement secure temporary directory handling (sandboxing).

7.  **Cleaning Pipeline**
    - Implement `FileProcessor` class.
    - Create logic to traverse directory trees.
    - **Filter 1:** Extensions (allow `.ts`, `.tsx`, `.py`, `.md` etc.).
    - **Filter 2:** Directories (exclude `node_modules`, `.git`, `dist`, `build`).
    - **Filter 3:** Content (basic size check).

8.  **Dataset Writer**
    - Implement logic to aggregate processed files into a `dataset.jsonl` file.
    - Format: `{"repo": "...", "path": "...", "content": "..."}`.

---

## 🔌 Phase 3: API Layer (FastAPI)
**Goal:** Expose the Engine via a REST API so the frontend can control it.

9.  **Standard API Structure**
    - Setup `main.py` and routers.
    - Define Pydantic models for Requests/Responses (e.g., `ScrapeRequest`, `JobStatus`).

10. **Job State Management (In-Memory)**
    - Create a simple in-memory store (Dict) to track `job_id` -> `status` (PENDING, RUNNING, COMPLETED, FAILED).
    - *Note:* This resets on server restart, which is fine for MVP.

11. **Endpoints Implementation**
    - `POST /api/jobs`: Accepts search criteria, creates a `job_id`, starts background task.
    - `GET /api/jobs/{job_id}`: Returns progress/status.
    - `GET /api/datasets`: Lists generated datasets on disk.

12. **Background Task runner**
    - Wire up the "Core Engine" logic (from Phase 2) to run inside a FastAPI `BackgroundTasks` wrapper.

---

## 🖥️ Phase 4: Frontend Dashboard (Next.js)
**Goal:** A beautiful, dark-mode UI to trigger jobs and see results.

13. **Layout & Design System**
    - Create a "Premium" layout wrapper (Sidebar, distinct dark header).
    - Define color palette in `globals.css` (Deep slate/zinc colors).

14. **Dashboard - Home/Create View**
    - **Form Component:** Inputs for "Search Query" (e.g., `language:typescript topic:nextjs`), "Max Repos", "Star Count".
    - **Submit Action:** Call `POST /api/jobs`.

15. **Dashboard - Job Status View**
    - **Polling Component:** Use `useEffect` with `setInterval` or React Query to poll `GET /api/jobs/{id}`.
    - **Visual Feedback:** Progress bars, "Processing repo X of Y", log stream window.

16. **Dashboard - Results View**
    - List finished datasets.
    - (Optional) Simple JSON viewer to preview a few lines of the output.

---

## 🔗 Phase 5: Integration & Polish
17. **CORS & Proxying**
    - Configure FastAPI CORS middleware to allow `localhost:3000`.
    - (Optional) Set up Next.js rewrites in `next.config.js` to proxy `/api` to the backend.

18. **Error Handling**
    - Handle GitHub API rate limits gracefully.
    - Handle clone failures (private repos/deleted repos).

19. **Testing Walkthrough**
    - Run a live end-to-end test: Type query -> Scrape 5 repos -> Verify `jsonl` output file exists.

---

## ⏭️ Future Phase (Post-MVP)
- Add Redis/Celery for persistent job queues.
- Add PostgreSQL for historical job data.
- Add S3 upload for datasets.
