import ScrapeForm from "@/components/scrape/ScrapeForm";
import { Suspense } from "react";

export default function ScrapePage() {
  return (
    <div className="page-shell mx-auto max-w-4xl">
      <section>
        <h1 className="page-title">New Scrape</h1>
        <p className="page-subtitle">Configure repository extraction and output format options.</p>
      </section>
      <Suspense fallback={<div className="card p-6 muted">Loading form...</div>}>
        <ScrapeForm />
      </Suspense>
    </div>
  );
}
