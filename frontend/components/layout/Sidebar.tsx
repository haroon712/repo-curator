"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  DashboardIcon,
  DatasetIcon,
  JobsIcon,
  RepoIcon,
  SparklesIcon
} from "@/components/ui/icons";

const links = [
  {
    href: "/dashboard",
    label: "Dashboard",
    detail: "Pipeline health",
    icon: DashboardIcon
  },
  {
    href: "/scrape",
    label: "Repository Explorer",
    detail: "Search and curate repos",
    icon: RepoIcon
  },
  {
    href: "/jobs",
    label: "Clone Jobs",
    detail: "Monitor extraction runs",
    icon: JobsIcon
  },
  {
    href: "/datasets",
    label: "Datasets",
    detail: "Review captured corpora",
    icon: DatasetIcon
  }
];

type SidebarProps = {
  onNavigate?: () => void;
};

export default function Sidebar({ onNavigate }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside
      className="flex h-full w-72 flex-col border-r px-4 py-5"
      style={{
        background: "linear-gradient(180deg, var(--sidebar), color-mix(in srgb, var(--sidebar) 80%, black 20%))"
      }}
    >
      <div className="card mb-6 overflow-hidden px-4 py-4">
        <div className="flex items-start gap-3">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl border"
            style={{
              background: "linear-gradient(135deg, var(--accent-soft), rgba(37, 99, 235, 0.22))",
              borderColor: "var(--border-strong)"
            }}
          >
            <SparklesIcon className="h-5 w-5 text-[var(--accent)]" />
          </div>
          <div className="min-w-0">
            <p className="section-kicker">RepoCurator</p>
            <h1 className="mt-2 text-lg font-semibold tracking-tight">Research cockpit</h1>
            <p className="mt-2 text-sm muted">Explore repositories, launch scrape jobs, and review exported datasets.</p>
          </div>
        </div>
      </div>

      <div className="mb-3 px-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] muted">Navigation</p>
      </div>

      <nav className="space-y-2">
        {links.map((link) => {
          const active =
            link.href === "/"
              ? pathname === "/"
              : pathname === link.href || pathname.startsWith(`${link.href}/`);
          const Icon = link.icon;

          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={onNavigate}
              className="group relative flex items-center gap-3 overflow-hidden rounded-2xl border px-4 py-3 transition"
              style={{
                background: active ? "linear-gradient(135deg, var(--hover), color-mix(in srgb, var(--hover) 70%, var(--card-elevated) 30%))" : "transparent",
                borderColor: active ? "var(--border-strong)" : "var(--border)"
              }}
            >
              <span
                className="absolute inset-y-3 left-0 w-1 rounded-r-full"
                style={{ background: active ? "var(--accent)" : "transparent" }}
              />
              <div
                className="flex h-11 w-11 items-center justify-center rounded-2xl border transition"
                style={{
                  background: active ? "var(--accent-soft)" : "color-mix(in srgb, var(--card-elevated) 72%, transparent)",
                  borderColor: active ? "var(--border-strong)" : "var(--border)"
                }}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold">{link.label}</p>
                <p className="mt-1 text-xs muted">{link.detail}</p>
              </div>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

