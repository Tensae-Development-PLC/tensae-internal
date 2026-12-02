"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Sidebar } from "@/components/shell/Sidebar";
import { TopBar } from "@/components/shell/TopBar";

function OpeningScreen() {
  return (
    <div className="grid min-h-screen place-items-center">
      <p className="text-sm text-muted-foreground" suppressHydrationWarning>
        Opening Tensae…
      </p>
    </div>
  );
}

const RAIL_KEY = "tensae.sidebar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
    setCollapsed(window.localStorage.getItem(RAIL_KEY) === "rail");
  }, []);

  function toggleRail(): void {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(RAIL_KEY, next ? "rail" : "expanded");
      return next;
    });
  }

  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!ready || loading) return;
    if (!user && pathname !== "/login") router.replace("/login");
    if (user && pathname === "/login") router.replace("/");
  }, [ready, loading, user, pathname, router]);

  if (pathname === "/login") return <>{children}</>;
  if (!ready || loading || !user) {
    return <OpeningScreen />;
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <Sidebar
        mobileOpen={navOpen}
        collapsed={collapsed}
        onNavigate={() => setNavOpen(false)}
        onToggleRail={toggleRail}
      />
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <TopBar onMenu={() => setNavOpen(true)} />
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
