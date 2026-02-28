import Link from "next/link";
import JobsTableClient from "@/components/jobs/JobsTableClient";

export default function JobsPage() {
  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Jobs</h1>
          <p className="page-subtitle">Track current and historical extraction pipelines.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link className="btn btn-soft" href="/jobs">
            Refresh
          </Link>
          <Link className="btn btn-primary" href="/scrape">
            New Scrape
          </Link>
        </div>
      </section>

      <JobsTableClient />
    </div>
  );
}
