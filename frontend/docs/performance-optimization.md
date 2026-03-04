# Performance Architecture (Next.js + Supabase + Redis + Realtime)

## Optimized Architecture

- **Server-first rendering**
  - Keep data fetching in Server Components (`app/dashboard/page.tsx`, `app/jobs/page.tsx`).
  - Render client components only for interactive islands.
- **Redis cache-aside**
  - Cache frequently read data with short TTL.
  - Fallback safely to Supabase when Redis is unavailable.
- **Realtime updates**
  - Supabase Realtime subscriptions for jobs/logs/targets.
  - Debounced refresh + cleanup to avoid reconnection storms and excessive traffic.
- **API response shaping**
  - Select only required columns.
  - Apply short-lived response caching for list endpoints.
  - Use `Cache-Control` headers for CDN edge reuse where safe.

## Redis Integration

- Utilities:
  - `lib/cache/redis.ts`
  - `lib/cache/cache-aside.ts`
  - `lib/cache/keys.ts`
  - `lib/cache/jobs-cache.ts`
- Pattern:
  1. Check Redis key.
  2. If hit, return cached payload.
  3. If miss, query Supabase.
  4. Store in Redis with TTL (`60s` typical).
  5. Return fresh payload.

## Query Optimization Rules

- Always avoid `select("*")` on hot paths.
- Fetch only needed columns, especially for:
  - `/api/jobs`
  - `/api/jobs/[jobId]`
  - `/api/jobs/[jobId]/logs`
  - `/dashboard`
- Push filtering to SQL (e.g. search) instead of fetching large sets and filtering in JS.
- Use composite indexes for common filter/order patterns.

See: `db/performance_indexes.sql`

## Realtime Implementation Notes

- Use singleton browser Supabase client (`utils/supabase/client.ts`) to reduce connection churn.
- Subscribe per user/job channel with Postgres change filters.
- Debounce refresh (`500-700ms`) when multiple events arrive in burst.
- Keep a low-frequency fallback polling loop (`30s`) for resilience.
- Always remove channels in `useEffect` cleanup.

## Route and Cache Policy

- Public pages: `revalidate` enabled for static regeneration.
- User-specific pages: `dynamic = "force-dynamic"`.
- API short-term cache headers where safe:
  - `s-maxage` + `stale-while-revalidate`.

## Network Optimization

- Enable compression and keep-alive in `next.config.mjs`.
- Use `next/image` for image optimization and AVIF/WebP transforms.
- Set long cache headers on immutable static assets (e.g. favicon).

## Monitoring and Debugging

- **Vercel Analytics**
  - Enable page and route analytics to monitor TTFB and route transitions.
- **Lighthouse**
  - Run CI baselines for LCP, TBT, CLS on key routes: `/`, `/dashboard`, `/jobs`.
- **Server performance logs**
  - Log request latency, cache hit/miss rate, and Supabase query duration by endpoint.
  - Alert when cache hit-rate drops or API p95 latency regresses.

## Example Folder Structure

```text
app/
  api/
    jobs/
    scrape/
  dashboard/
  jobs/
components/
  dashboard/
  jobs/
  datasets/
lib/
  cache/
    redis.ts
    cache-aside.ts
    keys.ts
    jobs-cache.ts
  dashboard-data.ts
  github.ts
utils/
  supabase/
db/
  jobs_schema.sql
  auth_email_uniqueness.sql
  performance_indexes.sql
docs/
  performance-optimization.md
```
