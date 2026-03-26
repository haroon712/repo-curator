import ActivityPanel from "@/components/dashboard/ActivityPanel";
import RepoTable from "@/components/dashboard/RepoTable";
import StatCard from "@/components/dashboard/StatCard";
import { getDashboardData } from "@/lib/dashboard-data";
import { createClient } from "@/utils/supabase/server";

type DashboardPanelsProps = {
  userId: string;
};

export default async function DashboardPanels({ userId }: DashboardPanelsProps) {
  const supabase = createClient();
  const data = await getDashboardData(supabase, userId);

  return (
    <>
      <section className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {data.statsList.map((item, index) => (
          <StatCard
            key={item.label}
            label={item.label}
            value={item.value}
            delta={index % 2 === 0 ? "..." : "..."}
          />
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_360px]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="section-kicker">Repository results</p>
              <h2 className="mt-3 section-title text-[1.35rem]">Recent repository activity</h2>
              <p className="mt-2 text-sm muted">Track the latest repositories captured by your scrape jobs.</p>
            </div>
            <input className="input-shell w-full max-w-sm text-sm" placeholder="Search table..." />
          </div>
          <RepoTable repos={data.recentRepos} />
        </div>
        <ActivityPanel items={data.activity.length > 0 ? data.activity : ["No recent activity."]} />
      </section>
    </>
  );
}
