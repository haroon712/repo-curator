Public GitHub repositories are:

Noisy

Inconsistent in structure

Filled with build artifacts

Often include irrelevant files

Mixed across multiple framework versions

Raw scraping leads to:

Poor-quality datasets

Non-reproducible experiments

Overfitting to noisy patterns

Licensing risks

RepoCurator solves this by:

Automating clean, structured, metadata-aware repository extraction.

🏗 System Architecture
GitHub API Search
        ↓
Repository Validation
        ↓
Shallow Clone (--depth 1)
        ↓
Sandboxed Processing
        ↓
Cleaning & Filtering
        ↓
Framework Detection
        ↓
Metadata Extraction
        ↓
Structured Output Dataset
🔧 Core Features
1️⃣ Repository Discovery

Uses GitHub Search API to filter repositories by:

Language (TypeScript, JavaScript)

Keywords (Next.js, React, app router)

Minimum stars

Recently updated

Non-archived

Example search query:

"nextjs" language:TypeScript stars:>20 pushed:>2023-01-01

This ensures higher-quality sources.

2️⃣ Shallow Cloning

Repositories are cloned using:

git clone --depth 1 <repo_url>

Benefits:

Faster cloning

Reduced disk usage

Avoids historical noise

Ideal for dataset extraction

3️⃣ Sandboxed Processing

Each repository is:

Cloned into isolated temporary directory

Size-limited

Scanned before processing

Never executed

Security priority:

No script execution

No dependency installation

No environment variable exposure

4️⃣ Cleaning & Filtering Pipeline

Automatically removes:

node_modules/

.next/

dist/

build/

coverage/

lockfiles

binary assets (images, fonts, media)

minified JS bundles

Keeps only:

.tsx

.ts

.jsx

.js

.css

configuration files

Optional filtering:

File size threshold (e.g., <200KB)

Ignore auto-generated files

Remove duplicate files

5️⃣ Framework Detection Engine

RepoCurator analyzes:

package.json dependencies

next.config.js

tsconfig.json

tailwind.config.js

directory structure (app/ vs pages/)

Extracted metadata:

{
  "framework": "nextjs",
  "router_type": "app_router",
  "typescript": true,
  "tailwind": true,
  "state_management": "zustand",
  "stars": 145,
  "last_updated": "2024-01-12"
}

This enables structured ML experimentation.

6️⃣ Dataset Formatting

Repositories are converted into structured records suitable for LLM training.

Output formats supported:

JSONL

YAML

Hugging Face Dataset format

Custom instruction-output format

Example:

{
  "instruction": "Implement a server component fetching user data in Next.js 14.",
  "output": "<clean code>",
  "metadata": {
    "framework": "nextjs14",
    "typescript": true
  }
}
📊 Research Applications

RepoCurator enables experiments such as:

High-star vs low-star dataset impact

App Router-only specialization

TypeScript-only training

Tailwind-heavy model adaptation

Framework version comparison

It supports research in:

Parameter-efficient fine-tuning (LoRA)

Domain specialization of SLMs

Continual adaptation of language models

Execution-guided training pipelines

🛠 Technology Stack

Backend:

Node.js or Python

Git CLI

GitHub REST API

File system processing

Optional:

PostgreSQL for metadata storage

S3-compatible storage for processed datasets

Frontend (optional integration):

Next.js dashboard

Repository monitoring UI

🔒 Security Considerations

RepoCurator:

Does not execute cloned code

Validates all repository URLs

Uses sandbox directories

Enforces file size limits

Applies rate limiting

Respects GitHub API quotas

Designed for safe large-scale ingestion.

⚖ Licensing & Compliance

Each repository record includes:

License type

Source URL

Author

Star count

Future enhancements include:

License-based filtering

MIT-only dataset generation

Automatic license tagging

Important for open-source dataset redistribution.

📦 Output Directory Structure
dataset/
  ├── repo_001/
  │     ├── metadata.json
  │     ├── src_app/
  │     └── components/
  ├── repo_002/
  │     ├── metadata.json
  │     └── src_app/
  └── aggregated_dataset.jsonl

Clean and reproducible.

📈 Planned Enhancements

Duplicate detection using hashing

Code similarity clustering

Repository quality scoring

Automatic benchmark generation

Execution-based validation (TypeScript compile checks)

Continuous update pipeline

🧪 Experimental Workflow

Define search filters

Fetch repositories via GitHub API

Clone shallow copies

Clean & filter code

Extract metadata

Format dataset

Train SLM

Evaluate benchmark

Iterate

Reproducibility is a first-class goal.

🌍 Long-Term Vision

RepoCurator aims to become:

A general-purpose infrastructure layer for framework-specific LLM dataset creation.

Future targets:

FastAPI

Django

React Native

Vue

Svelte

Backend microservices

The goal is systematic domain specialization.

🧑‍🎓 Academic Relevance

This project demonstrates:

Applied data engineering

Scalable scraping architecture

Security-aware system design

Machine learning dataset curation

Research-driven experimentation mindset

It is structured to support graduate-level research applications.

📝 License

TBD — License selection pending redistribution compliance strategy.

🤝 Contribution Guidelines

Ensure reproducibility

Follow structured output format

Maintain security standards

Preserve metadata integrity

🔥 Closing Statement

RepoCurator is not just a scraper.

It is a controlled, research-oriented data ingestion engine designed to bridge the gap between public repositories and structured LLM specialization datasets.

That’s how you turn raw GitHub into scientific experimentation infrastructur