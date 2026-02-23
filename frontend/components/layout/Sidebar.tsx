"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Home" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/scrape", label: "New Scrape" },
  { href: "/jobs", label: "Jobs" },
  { href: "/datasets", label: "Datasets" },
  { href: "/settings", label: "Settings" }
];

type SidebarProps = {
  onNavigate?: () => void;
};

export default function Sidebar({ onNavigate }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside
      className="h-full w-60 border-r px-4 py-6"
      style={{
        background: "linear-gradient(180deg, var(--sidebar), var(--card))"
      }}
    >
      <div className="mb-8 px-2">
        <p className="text-xs uppercase tracking-wider muted">RepoCurator</p>
        <h1 className="text-xl font-semibold">Control Panel</h1>
      </div>

      <div className="card mb-6 p-3">
        <p className="text-xs muted">Workspace</p>
        <p className="mt-1 text-sm font-semibold">Research Ops</p>
        <p className="text-xs muted">Pro Plan</p>
      </div>

      <nav className="space-y-2">
        <p className="px-1 text-xs uppercase tracking-wide muted">Navigation</p>
        {links.map((link) => {
          const active =
            link.href === "/"
              ? pathname === "/"
              : pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={onNavigate}
              className="group relative block rounded-lg border px-3 py-2 text-sm transition"
              style={{
                background: active ? "var(--hover)" : "transparent",
                borderColor: active ? "var(--hover)" : "var(--border)"
              }}
            >
              <span
                className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r"
                style={{ background: active ? "#2ea043" : "transparent" }}
              />
              {link.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-6 rounded-lg border p-3 text-xs muted">
        <p>Storage</p>
        <p className="mt-1 font-semibold" style={{ color: "var(--text)" }}>
          47.2 GB / 100 GB
        </p>
      </div>
    </aside>
  );
}
