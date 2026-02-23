"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/layout/Sidebar";
import Topbar from "@/components/layout/Topbar";

type AppShellProps = {
  children: React.ReactNode;
};

export default function AppShell({ children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const isPublicRoute = pathname === "/" || pathname.startsWith("/login");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", "dark");
  }, []);

  if (isPublicRoute) {
    return <main className="h-screen overflow-y-auto">{children}</main>;
  }

  return (
    <div className="h-screen">
      <div className="flex h-screen overflow-hidden">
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

        <main className="flex h-screen w-full flex-col overflow-hidden">
          <Topbar onMenuOpen={() => setMobileOpen(true)} />
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto max-w-[1280px] px-4 py-6 md:px-8">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
