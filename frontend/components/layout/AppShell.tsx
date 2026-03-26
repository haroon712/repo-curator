"use client";

import { useEffect, useState } from "react";
import Sidebar from "@/components/layout/Sidebar";
import Topbar from "@/components/layout/Topbar";

type AppShellProps = {
  children: React.ReactNode;
};

export default function AppShell({ children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", "dark");
  }, []);

  return (
    <div className="relative h-screen">
      <div className="pointer-events-none absolute inset-0 opacity-80">
        <div className="absolute left-[-12%] top-16 h-72 w-72 rounded-full bg-sky-400/10 blur-3xl" />
        <div className="absolute bottom-10 right-[-8%] h-80 w-80 rounded-full bg-emerald-400/10 blur-3xl" />
      </div>
      <div className="relative flex h-screen overflow-hidden">
        <div className="hidden md:block">
          <Sidebar />
        </div>

        {mobileOpen ? (
          <div className="fixed inset-0 z-40 md:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-black/50"
              aria-label="Close navigation overlay"
              onClick={() => setMobileOpen(false)}
            />
            <div className="absolute left-0 top-0 h-full">
              <Sidebar onNavigate={() => setMobileOpen(false)} />
            </div>
          </div>
        ) : null}

        <main className="flex h-screen min-w-0 w-full flex-col overflow-hidden">
          <Topbar onMenuOpen={() => setMobileOpen(true)} />
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[1360px] px-4 py-8 sm:px-6 lg:px-10">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
