import dynamic from "next/dynamic";

const ScrapeForm = dynamic(() => import("@/components/scrape/ScrapeForm"), {
  loading: () => <div className="card p-6 muted">Loading form...</div>
});

export default function ScrapePage() {
  return (
    <div className="page-shell mx-auto max-w-4xl">
      <section>
        <h1 className="page-title">New Scrape</h1>
        <p className="page-subtitle">Configure repository extraction and output format options.</p>
      </section>
      <ScrapeForm />
    </div>
  );
}
