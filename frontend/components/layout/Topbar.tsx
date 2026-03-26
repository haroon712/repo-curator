"use client";

import { FormEvent, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  LoadingIcon,
  LogoutIcon,
  MenuIcon,
  SearchIcon,
  ThemeIcon
} from "@/components/ui/icons";

type TopbarProps = {
  onMenuOpen: () => void;
};

export default function Topbar({ onMenuOpen }: TopbarProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
  }

  function toggleTheme() {
    const root = document.documentElement;
    const theme = root.getAttribute("data-theme");
    root.setAttribute("data-theme", theme === "light" ? "dark" : "light");
  }

  async function handleLogout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-xl"
      style={{
        background: "linear-gradient(180deg, var(--topbar-soft), var(--topbar))",
        borderBottomColor: "var(--border)"
      }}
    >
      <div className="mx-auto flex min-h-20 max-w-[1360px] items-center gap-4 px-4 py-4 sm:px-6 lg:px-10">
        <button
          type="button"
          onClick={onMenuOpen}
          className="btn btn-secondary !rounded-2xl !px-3 md:hidden"
          aria-label="Open navigation"
        >
          <MenuIcon className="h-4 w-4" />
        </button>

        <div className="hidden min-w-0 items-center gap-3 md:flex">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl border"
            style={{
              background: "linear-gradient(135deg, rgba(96, 165, 250, 0.18), rgba(37, 99, 235, 0.1))",
              borderColor: "var(--border-strong)"
            }}
          >
            <Image src="/favicon.png" alt="RepoCurator" width={22} height={22} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight">RepoCurator Workspace</p>
            <p className="text-sm muted">Operational search, scraping, and dataset review</p>
          </div>
        </div>

        <form className="hidden min-w-0 flex-1 lg:block" onSubmit={handleSearch}>
          <div className="flex items-center gap-3 rounded-[1.15rem] border px-4 py-3" style={{ background: "color-mix(in srgb, var(--card-elevated) 78%, transparent)" }}>
            <SearchIcon className="h-4 w-4 text-[var(--muted)]" />
            <input
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              placeholder="Search jobs, datasets, repositories, files..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
            <button type="submit" className="btn btn-ghost !px-3 !py-2 text-xs">
              Search
            </button>
          </div>
        </form>

        <div className="ml-auto flex items-center gap-2">
          <button type="button" className="btn btn-secondary !rounded-2xl !px-3" onClick={toggleTheme}>
            <ThemeIcon className="h-4 w-4" />
            <span className="hidden sm:inline">Theme</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary !rounded-2xl"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? <LoadingIcon className="h-4 w-4 animate-spin" /> : <LogoutIcon className="h-4 w-4" />}
            <span>{loggingOut ? "Logging out..." : "Log out"}</span>
          </button>
          <div
            className="hidden h-11 w-11 items-center justify-center rounded-full border text-sm font-semibold lg:flex"
            style={{ background: "color-mix(in srgb, var(--card-elevated) 72%, transparent)" }}
          >
            HP
          </div>
        </div>
      </div>
    </header>
  );
}
