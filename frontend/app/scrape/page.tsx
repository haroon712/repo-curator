import ExtractionOptions from "@/components/scrape/ExtractionOptions";
import ScrapeForm from "@/components/scrape/ScrapeForm";

export default function ScrapePage() {
  return (
    <div className="page-shell mx-auto max-w-4xl">
      <section>
        <h1 className="page-title">New Scrape</h1>
        <p className="page-subtitle">Configure repository extraction and output format options.</p>
      </section>
      <ScrapeForm />
      <ExtractionOptions />
    </div>
  );
}
