"use client";

import {
  CalendarDays,
  ChevronsUpDown,
  Files,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MessagesSquare,
  Moon,
  PanelLeft,
  PanelLeftClose,
  Sun,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { initials } from "@/lib/format";
import { InlineLock, cx } from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { useTheme } from "@/components/providers/ThemeProvider";

const links = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/finance", label: "Finance", icon: Wallet },
  { href: "/tasks", label: "Tasks", icon: ListChecks },
  { href: "/documents", label: "Documents", icon: Files },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/meetings", label: "Meetings", icon: MessagesSquare },
];

function active(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({
  mobileOpen,
  collapsed,
  onNavigate,
  onToggleRail,
}: {
  mobileOpen: boolean;
  collapsed: boolean;
  onNavigate: () => void;
  onToggleRail: () => void;
}) {
  const pathname = usePathname();
  const { user } = useAuth();
  const rail = collapsed;

  return (
    <>
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-30 bg-overlay md:hidden"
          onClick={onNavigate}
        />
      ) : null}
      <aside
        aria-label="Workspace navigation"
        aria-expanded={!rail}
        className={cx(
          "flex shrink-0 flex-col overflow-visible border-r border-border bg-sidebar text-sidebar-foreground",
          "fixed inset-y-0 left-0 z-40 h-dvh max-w-[85vw] transition-[width,transform] duration-200 ease-out",
          "md:sticky md:top-0 md:z-30 md:max-w-none md:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
          rail ? "w-72 md:w-16" : "w-72 md:w-60",
        )}
      >
        <div className={cx("flex h-14 items-center", rail ? "justify-center px-2" : "gap-3 px-4")}>
          <div className="group relative hidden h-9 w-9 shrink-0 md:block">
            {rail ? (
              <button
                type="button"
                aria-label="Expand navigation"
                title="Expand navigation"
                onClick={onToggleRail}
                className="grid h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <PanelLeft className="size-4" />
              </button>
            ) : (
              <>
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition group-hover:opacity-0">
                  T
                </span>
                <button
                  type="button"
                  aria-label="Collapse navigation"
                  title="Collapse to icons"
                  onClick={onToggleRail}
                  className="absolute inset-0 grid place-items-center rounded-lg bg-muted text-foreground opacity-0 transition group-hover:opacity-100"
                >
                  <PanelLeftClose className="size-4" />
                </button>
              </>
            )}
          </div>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground md:hidden">
            T
          </span>
          <div className={cx("min-w-0", rail && "md:hidden")}>
            <p className="truncate text-sm font-semibold tracking-tight text-foreground">Tensae</p>
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Internal</p>
          </div>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2 pt-4">
          {links.map((link) => {
            const Icon = link.icon;
            const isActive = active(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                title={link.label}
                onClick={onNavigate}
                className={cx(
                  "flex items-center rounded py-1.5 text-sm font-medium transition",
                  rail ? "justify-center px-2" : "gap-2.5 px-2.5",
                  isActive
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <InlineLock>
                  <Icon className="size-4 shrink-0" />
                </InlineLock>
                <span className={cx("truncate", rail && "md:hidden")}>{link.label}</span>
              </Link>
            );
          })}
        </nav>
        {user ? <ProfileMenu rail={rail} /> : null}
      </aside>
    </>
  );
}

function ProfileMenu({ rail }: { rail: boolean }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  return (
    <div ref={rootRef} className="relative border-t border-border p-2">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cx(
          "flex w-full items-center rounded-xl border border-border bg-card text-left shadow-sm transition hover:bg-muted",
          rail ? "justify-center p-1.5 md:p-1.5" : "gap-2.5 px-2 py-2",
        )}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
          {initials(user.name)}
        </span>
        <span className={cx("min-w-0 flex-1", rail && "md:hidden")}>
          <span className="block truncate text-sm font-medium tracking-tight text-foreground">{user.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
        </span>
        <ChevronsUpDown className={cx("size-4 shrink-0 text-muted-foreground", rail && "md:hidden")} />
      </button>
      {open ? (
        <div
          role="menu"
          className={cx(
            "absolute z-50 w-56 overflow-hidden rounded-2xl border border-border bg-card py-1 shadow-xl",
            rail ? "bottom-2 left-full ml-2" : "bottom-full left-0 mb-2 md:bottom-2 md:left-full md:mb-0 md:ml-2",
          )}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              toggleTheme();
              setOpen(false);
            }}
            className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm text-foreground hover:bg-muted"
          >
            {theme === "dark" ? <Sun className="size-4 text-muted-foreground" /> : <Moon className="size-4 text-muted-foreground" />}
            {theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          </button>
          <div className="my-1 border-t border-border" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              logout();
            }}
            className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm text-foreground hover:bg-muted"
          >
            <LogOut className="size-4 text-muted-foreground" />
            Log out
          </button>
        </div>
      ) : null}
    </div>
  );
}
