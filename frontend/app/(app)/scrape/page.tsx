import dynamic from "next/dynamic";

const ScrapeForm = dynamic(() => import("@/components/scrape/ScrapeForm"), {
  loading: () => <div className="card p-6 muted">Loading form...</div>
});

export default function ScrapePage() {
  return (
    <div className="page-shell mx-auto max-w-[1360px]">
      <section className="card overflow-hidden p-6 md:p-8">
        <p className="section-kicker">Repository discovery</p>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-3xl">
            <h1 className="page-title">Repository Explorer</h1>
            <p className="page-subtitle">
              Search and curate high-quality GitHub repositories, preview the strongest candidates, then launch a scrape job with the exact extraction settings you need.
            </p>
          </div>
          <div className="rounded-2xl border px-4 py-3 text-sm" style={{ background: "var(--accent-soft)" }}>
            <p className="font-semibold">Flow</p>
            <p className="mt-1 muted">Search, review, clone, export.</p>
          </div>
        </div>
      </section>
      <ScrapeForm />
    </div>
  );
}
