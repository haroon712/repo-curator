import JobProgress from "@/components/jobs/JobProgress";
import JobSteps from "@/components/jobs/JobSteps";
import LogViewer from "@/components/jobs/LogViewer";

type JobDetailPageProps = {
  params: { jobId: string };
};

export default function JobDetailPage({ params }: JobDetailPageProps) {
  const logs = [
    "[09:29:01] Repository validated",
    "[09:29:03] Cloning started",
    "[09:29:27] Clone completed",
    "[09:29:40] File filtering completed",
    "[09:30:02] Data extraction in progress"
  ];

  return (
    <div className="page-shell">
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Job {params.jobId}</h1>
          <p className="page-subtitle">Live execution details and processing logs.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Cancel
          </button>
          <button className="btn btn-primary" type="button">
            Retry
          </button>
        </div>
      </section>

      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="status-pill border">Repo: acme/app-router-showcase</span>
          <span className="status-pill border">Dataset: ds_20260220_002</span>
          <span className="status-pill border text-warning">Status: EXTRACTING</span>
        </div>
      </section>
      <JobProgress value={72} />
      <JobSteps currentStep={3} />
      <LogViewer logs={logs} />
    </div>
  );
}
