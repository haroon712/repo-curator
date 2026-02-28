import LoginForm from "@/app/login/LoginForm";

type LoginPageProps = {
  searchParams: { next?: string };
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <div className="min-h-screen px-4 py-14 sm:px-6">
      <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-[1.2fr_0.9fr]">
        <section className="card p-8">
          <p className="text-xs uppercase tracking-[0.22em] muted">RepoCurator</p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight">Secure Research Dataset Operations</h1>
          <p className="mt-4 max-w-xl text-sm muted">
            Create an account or sign in to launch scraping jobs, inspect logs, and curate export-ready datasets from
            GitHub repositories.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {[
              { label: "Search + Clone", value: "Automated" },
              { label: "Pipeline Tracking", value: "Live Jobs" },
              { label: "Dataset Export", value: "JSONL + Parquet" }
            ].map((item) => (
              <div key={item.label} className="rounded-lg border p-3">
                <p className="text-xs muted">{item.label}</p>
                <p className="mt-1 text-sm font-semibold">{item.value}</p>
              </div>
            ))}
          </div>
        </section>
        <LoginForm nextParam={searchParams.next} />
      </div>
    </div>
  );
}
