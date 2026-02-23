import ActivityPanel from "@/components/dashboard/ActivityPanel";
import RepoTable from "@/components/dashboard/RepoTable";
import StatCard from "@/components/dashboard/StatCard";
import { activity, recentRepos, stats } from "@/lib/data";

export default function DashboardPage() {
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
          <button className="btn btn-primary" type="button">
            New Scrape
          </button>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item, index) => (
          <StatCard key={item.label} label={item.label} value={item.value} delta={index % 2 === 0 ? "+6.4%" : "+2.1%"} />
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="section-title">Scraped URLs</h2>
            <input
              className="input-shell w-full max-w-sm text-sm"
              placeholder="Search table..."
            />
          </div>
          <RepoTable repos={recentRepos} />
        </div>
        <ActivityPanel items={activity} />
      </section>
    </div>
  );
}
