import Link from "next/link";
import { jobs } from "@/lib/data";

function statusColor(status: string) {
  if (status === "QUEUED") return "#71717a";
  if (status === "CLONING") return "#58a6ff";
  if (status === "EXTRACTING") return "#d29922";
  if (status === "COMPLETED") return "#2ea043";
  return "#f85149";
}

export default function JobsPage() {
  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Jobs</h1>
          <p className="page-subtitle">Track current and historical extraction pipelines.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Refresh
          </button>
          <button className="btn btn-primary" type="button">
            New Scrape
          </button>
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3">
        <input className="input-shell w-full max-w-sm text-sm" placeholder="Search by job, repo, or dataset..." />
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Status: All
          </button>
          <button className="btn btn-soft" type="button">
            Last 24h
          </button>
        </div>
      </section>

      <div className="card card-lift table-shell overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="px-4 py-3 font-medium">Job ID</th>
              <th className="px-4 py-3 font-medium">Repo</th>
              <th className="px-4 py-3 font-medium">Dataset ID</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Progress</th>
              <th className="px-4 py-3 font-medium">Started At</th>
              <th className="px-4 py-3 font-medium">Duration</th>
              <th className="px-4 py-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr key={job.jobId} className="border-b last:border-b-0">
                <td className="px-4 py-3">{job.jobId}</td>
                <td className="px-4 py-3">{job.repo}</td>
                <td className="px-4 py-3">{job.datasetId}</td>
                <td className="px-4 py-3">
                  <span className="status-pill border" style={{ color: statusColor(job.status), borderColor: statusColor(job.status) }}>
                    {job.status}
                  </span>
                </td>
                <td className="px-4 py-3">{job.progress}%</td>
                <td className="px-4 py-3">{job.startedAt}</td>
                <td className="px-4 py-3">{job.duration}</td>
                <td className="px-4 py-3">
                  <Link
                    href={`/jobs/${job.jobId}`}
                    className="btn btn-soft inline-flex items-center !px-3 !py-1"
                  >
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
