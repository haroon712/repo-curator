import { Suspense } from "react";
import DashboardPanels from "@/components/dashboard/DashboardPanels";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/dashboard");
  }

  return (
    <div className="page-shell">
      <section className="card overflow-hidden p-6 md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-3xl">
            <p className="section-kicker">Dashboard</p>
            <h1 className="mt-4 page-title">Operational Overview</h1>
            <p className="page-subtitle">
              Monitor scraping pipelines, dataset throughput, and repository activity in one clean workspace designed for research operations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-secondary" type="button">
              Export Data
            </button>
            <a href="/scrape" className="btn btn-primary">
              New Scrape
            </a>
          </div>
        </div>
      </section>

      <Suspense
        fallback={
          <section className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="card h-36 animate-pulse p-6" />
            ))}
          </section>
        }
      >
        <DashboardPanels userId={user.id} />
      </Suspense>
    </div>
  );
}
