import dynamicImport from "next/dynamic";

type JobDetailPageProps = {
  params: { jobId: string };
};

const JobDetailClient = dynamicImport(() => import("@/components/jobs/JobDetailClient"), {
  loading: () => <div className="card p-6 text-sm muted">Loading job details...</div>
});

export const dynamic = "force-dynamic";

export default function JobDetailPage({ params }: JobDetailPageProps) {
  return <JobDetailClient jobId={params.jobId} />;
}
