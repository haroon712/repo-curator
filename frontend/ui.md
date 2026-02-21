This is a:

Research Dataset Engineering Dashboard

Tone:

Minimal

Technical

Calm

Professional

GitHub-inspired

Zinc-based

No gradients. No playful UI.

🏗 COMPLETE SITE STRUCTURE (Next.js 14 – App Router)
app/
│
├── layout.tsx
├── globals.css
│
├── page.tsx                        → Dashboard
│
├── scrape/
│   └── page.tsx                    → Start New Scrape
│
├── jobs/
│   ├── page.tsx                    → All Jobs
│   └── [jobId]/
│       └── page.tsx                → Job Detail (Live Status)
│
├── datasets/
│   ├── page.tsx                    → All Datasets
│   └── [datasetId]/
│       ├── page.tsx                → Dataset Overview
│       ├── explorer/
│       │   └── page.tsx            → File Tree Explorer
│       └── preview/
│           └── page.tsx            → TXT / JSONL Preview
│
├── settings/
│   └── page.tsx
│
└── components/
    ├── layout/
    │   ├── Sidebar.tsx
    │   ├── Topbar.tsx
    │   └── AppShell.tsx
    │
    ├── dashboard/
    │   ├── StatCard.tsx
    │   ├── RepoTable.tsx
    │   └── ActivityPanel.tsx
    │
    ├── scrape/
    │   ├── ScrapeForm.tsx
    │   └── ExtractionOptions.tsx
    │
    ├── jobs/
    │   ├── JobProgress.tsx
    │   ├── JobSteps.tsx
    │   └── LogViewer.tsx
    │
    ├── datasets/
    │   ├── DatasetCard.tsx
    │   ├── FileTree.tsx
    │   ├── FilePreview.tsx
    │   └── TokenEstimate.tsx
    │
    └── ui/ (shadcn components)

Clean. Modular. Scalable.

🖥 PAGE-BY-PAGE STRUCTURE
1️⃣ DASHBOARD (/)
Purpose:

Overview of all scraping + datasets.

Layout:

Top Section:

4 Stat Cards (horizontal grid)

Total Repositories
Active Jobs
Datasets Created
Total Storage Used

Middle Section:

Scraped URLs Table

Repo URL

Dataset ID

Status badge

Files

Format

Created At

Actions

Right Panel (optional on large screens):

Recent Activity Feed

API Rate Limit Status

2️⃣ NEW SCRAPE (/scrape)
Layout:

Centered max-width container.

Section 1 — Repository Input Card

GitHub URL input

Branch selector

Shallow clone toggle

Output format selector:

TXT

JSONL

Parquet

Primary Button:

Start Cloning & Extraction

Section 2 — Extraction Configuration

File type filter

Exclude folders

Merge to single TXT toggle

Preserve structure toggle

Min file size filter

3️⃣ JOBS LIST (/jobs)

Table view:

Job ID

Repo

Dataset ID

Status

Progress %

Started At

Duration

Action → View

4️⃣ JOB DETAIL (/jobs/[jobId])
Top:

Repo Name

Dataset ID

Status Badge

Cancel / Retry Button

Middle:

Progress Bar (animated)

Step List:

✔ Repository Validated
✔ Cloning
✔ File Filtering
⬜ Data Extraction
⬜ TXT Conversion
⬜ Finalization
Bottom:

Live Log Panel

Monospace font

Scrollable

Timestamped

5️⃣ DATASETS LIST (/datasets)

Card Grid:

Each card shows:

Dataset ID

Repo Name

File Count

Size

Format

Created At

View Button

6️⃣ DATASET DETAIL (/datasets/[datasetId])

Tabs:

Overview

Explorer

Preview

Stats

Overview Tab

Repo Source

Total Files

Lines of Code

Estimated Tokens

Format

Download Button

Explorer Tab

Split Layout:

Left:

Folder Tree

Right:

File Preview

Search bar at top.

Preview Tab

If TXT:

Show first 300 lines

Download full file button

If JSONL:

Paginated preview

Stats Tab

File type distribution

Lines per language

Size per folder

Token estimate

🎨 COMPLETE COLOR PALETTE (GitHub × Zinc Hybrid)

Default Mode: Dark

Background Layers
Layer	Color
Main Background	zinc-950 (#09090b)
Sidebar	zinc-900 (#18181b)
Card	zinc-800 (#27272a)
Hover	zinc-700 (#3f3f46)
Border	zinc-700
Accent Colors
Purpose	Color
Primary	#2ea043 (GitHub green)
Primary Hover	#238636
Info	#58a6ff
Warning	#d29922
Error	#f85149
Success	#3fb950
Text Colors
Type	Color
Primary Text	zinc-100
Secondary	zinc-400
Muted	zinc-500
Disabled	zinc-600
Badge Colors

Status → Color mapping:

Queued → zinc-500
Cloning → #58a6ff
Extracting → #d29922
Completed → #2ea043
Failed → #f85149

🌗 Light Mode Palette

Main Background → zinc-50
Sidebar → white
Card → white
Border → zinc-200
Primary Text → zinc-900
Secondary → zinc-600

Primary Green stays same.

🎛 Design Rules

No gradients.

No blur effects.

No glass UI.

Use rounded-lg only.

Borders subtle but visible.

Cards spaced with large padding (p-6 minimum).

Logs always monospace.

🧠 Typography

UI: Inter

Logs / Code: JetBrains Mono

Headings: Semi-bold only (never bold heavy)

Hierarchy:

h1 → text-2xl

h2 → text-xl

h3 → text-lg

No oversized typography.

🧱 Layout System

Sidebar width: 240px
Content max width: 1280px
Container padding: px-8
Section gap: gap-6
Grid gap: gap-4

🔥 Advanced UX Touches

Theme toggle in topbar

Copy dataset ID button

One-click download

Search inside table

Keyboard shortcut:

Cmd + K → Command palette (optional future)

🧩 Visual Identity Summary

This should feel like:

GitHub repo page

Combined with Vercel dashboard

Built for engineers

Not made for marketing

Serious. Structured. Sharp.