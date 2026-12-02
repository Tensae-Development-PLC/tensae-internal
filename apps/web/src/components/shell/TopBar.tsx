"use client";

import type { NotificationDto } from "@tensae/shared";
import { Bell, Menu } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { cx } from "@/components/ui";

export function TopBar({ onMenu }: { onMenu: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [items, setItems] = useState<NotificationDto[]>([]);

  async function refresh(): Promise<void> {
    const [unread, list] = await Promise.all([
      api<{ data: { count: number } }>("/api/v1/notifications/unread-count"),
      api<{ data: NotificationDto[] }>("/api/v1/notifications?limit=8"),
    ]);
    setCount(unread.data.count);
    setItems(list.data);
  }

  useEffect(() => {
    void refresh().catch(() => undefined);
    const timer = window.setInterval(() => {
      void refresh().catch(() => undefined);
    }, 20000);
    return () => window.clearInterval(timer);
  }, []);

  async function openItem(item: NotificationDto): Promise<void> {
    if (!item.readAt) {
      await api(`/api/v1/notifications/${item.id}/read`, { method: "POST" });
      void refresh();
    }
    setOpen(false);
    if (item.entityType === "task" && item.entityId) router.push(`/tasks?focus=${item.entityId}`);
    if (item.entityType === "document" && item.entityId) router.push(`/documents/${item.entityId}`);
  }

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-transparent px-4 pt-5 sm:px-6 lg:px-8">
      <button
        type="button"
        aria-label="Open menu"
        onClick={onMenu}
        className="pointer-events-auto grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
      >
        <Menu className="size-4" />
      </button>
      <div className="pointer-events-auto relative ml-auto">
        <button
          type="button"
          aria-label="Notifications"
          onClick={() => setOpen((value) => !value)}
          className="relative grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Bell className="size-4" />
          {count > 0 ? (
            <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-danger-foreground">
              {count > 9 ? "9+" : count}
            </span>
          ) : null}
        </button>
        {open ? (
          <div className="absolute right-0 z-30 mt-2 w-[min(20rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-border bg-card shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">Alerts</p>
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-foreground"
                onClick={() => {
                  void api("/api/v1/notifications/read-all", { method: "POST" }).then(refresh);
                }}
              >
                Mark all read
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {items.length === 0 ? <p className="px-3 py-6 text-sm text-muted-foreground">No alerts yet.</p> : null}
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void openItem(item)}
                  className={cx("block w-full border-b border-border px-3 py-3 text-left hover:bg-muted", !item.readAt && "bg-success-muted")}
                >
                  <p className="text-sm text-foreground">{item.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.body}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{formatWhen(item.createdAt)}</p>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </header>
  );
}
