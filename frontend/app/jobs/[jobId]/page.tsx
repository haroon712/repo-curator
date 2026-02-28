import JobDetailClient from "@/components/jobs/JobDetailClient";

type JobDetailPageProps = {
  params: { jobId: string };
};

export default function JobDetailPage({ params }: JobDetailPageProps) {
  return <JobDetailClient jobId={params.jobId} />;
}
