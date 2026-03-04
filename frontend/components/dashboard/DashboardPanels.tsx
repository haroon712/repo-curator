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
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.statsList.map((item, index) => (
          <StatCard
            key={item.label}
            label={item.label}
            value={item.value}
            delta={index % 2 === 0 ? "..." : "..."}
          />
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Scraped URLs</h2>
            <input className="input-shell w-full max-w-sm text-sm" placeholder="Search table..." />
          </div>
          <RepoTable repos={data.recentRepos} />
        </div>
        <ActivityPanel items={data.activity.length > 0 ? data.activity : ["No recent activity."]} />
      </section>
    </>
  );
}
