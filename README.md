# RepoCurator

RepoCurator is a research-grade GitHub scraper and dataset curator designed to find, clone, and process repositories into high-quality datasets for LLM training and software research.

The project uses a unified Next.js and TypeScript architecture to provide a high-performance control panel and processing engine in a single codebase.

## Features
- Deep search via GitHub API
- Efficient shallow cloning (`--depth 1`)
- Smart cleaning (filters noisy folders and binary content)
- Structured output (TXT and JSONL)
- Modern dashboard for jobs, logs, and datasets

## Technology Stack
- Next.js 14 (App Router)
- TypeScript
- Supabase (Auth + Postgres)
- Tailwind + Shadcn/UI
- GitHub API integration

## Quickstart
1. Prerequisites:
   - Node.js 18+
   - pnpm or npm
   - GitHub token
   - Supabase project
2. Install:
   ```bash
   cd frontend
   pnpm install  # or npm install
   ```
3. Configure environment:
   - Copy `frontend/.env.example` to `frontend/.env.local` and fill values.
4. Run:
   ```bash
   npm run dev
   ```
5. Open http://localhost:3000

## Deploy
See `frontend/docs/deploy.md`.

Optional one-click deploy (replace with your repo URL):

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/git/external?repository-url=YOUR_REPO_URL)

## Included
- Full source code (frontend + API routes + job runner)
- Supabase SQL schema in `frontend/db/jobs_schema.sql`
- Deploy guide in `frontend/docs/deploy.md`

## Not Included
- Hosted infrastructure or paid third-party accounts
- GitHub tokens or Supabase credentials

## Testing
```bash
cd frontend
npm run test
```

## Roadmap (Short)
- PARQUET export support
- Background job queueing
- S3 dataset export

## License
MIT. See `LICENSE`.

