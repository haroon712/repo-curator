"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type TopbarProps = {
  onMenuOpen: () => void;
};

export default function Topbar({ onMenuOpen }: TopbarProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/scrape?q=${encodeURIComponent(searchQuery.trim())}`);
  }
  function toggleTheme() {
    const root = document.documentElement;
    const theme = root.getAttribute("data-theme");
    root.setAttribute("data-theme", theme === "light" ? "dark" : "light");
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }

  return (
    <header
      className="sticky top-0 z-30 border-b"
      style={{
        background: "linear-gradient(180deg, var(--topbar-soft), var(--topbar))",
        borderBottomColor: "var(--border-strong)"
      }}
    >
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-3 px-4 md:px-8">
        <button
          type="button"
          onClick={onMenuOpen}
          className="rounded-lg border px-3 py-1 text-sm md:hidden"
          aria-label="Open navigation"
        >
          Menu
        </button>

        <div className="hidden items-center gap-3 md:flex">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg border text-xs font-semibold"
            style={{ background: "var(--card-soft)" }}
          >
            RC
          </div>
          <p className="text-sm muted">Research Dataset Engineering Dashboard</p>
        </div>

        <form className="hidden flex-1 px-4 lg:block" onSubmit={handleSearch}>
          <input
            className="input-shell w-full text-sm"
            placeholder="Search jobs, datasets, repositories..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </form>

        <div className="flex items-center gap-2">
          <Link href="/scrape" className="btn btn-soft hidden md:inline-flex">
            New Scrape
          </Link>
          <button type="button" className="btn btn-soft" onClick={handleLogout}>
            Log out
          </button>
          <button
            type="button"
            className="btn"
            style={{ borderColor: "#2ea043", color: "#3fb950" }}
            onClick={toggleTheme}
          >
            Theme
          </button>
          <div
            className="hidden h-9 w-9 items-center justify-center rounded-full border text-xs font-semibold md:flex"
            style={{ background: "var(--card-soft)" }}
          >
            HP
          </div>
        </div>
      </div>
    </header>
  );
}
