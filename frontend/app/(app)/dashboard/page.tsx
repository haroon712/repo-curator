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
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-subtitle">Monitor scraping pipelines, datasets, and operational health.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-soft" type="button">
            Export Data
          </button>
          <a href="/scrape" className="btn btn-primary">
            New Scrape
          </a>
        </div>
      </section>

      <Suspense
        fallback={
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="card h-28 animate-pulse p-6" />
            ))}
          </section>
        }
      >
        <DashboardPanels userId={user.id} />
      </Suspense>
    </div>
  );
}
