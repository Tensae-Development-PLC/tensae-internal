"use client";

import type { DashboardDto, TransactionDto } from "@tensae/shared";
import { ArrowRight, Briefcase, Bus, Laptop, Landmark, Receipt, Repeat, TrendingDown, TrendingUp, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { BalanceChart } from "@/components/BalanceChart";
import { Money } from "@/components/Money";
import { Badge, EmptyState, ErrorNote, PageHeader, cx } from "@/components/ui";
import { api } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { PRIORITY_LABEL } from "@/lib/labels";
import { useQuery } from "@/lib/useQuery";

export default function OverviewPage() {
  const query = useQuery("dashboard", () => api<{ data: DashboardDto }>("/api/v1/dashboard"));
  const data = query.data?.data;

  useEffect(() => {
    const timer = window.setInterval(() => {
      void query.reload();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [query.reload]);

  return (
    <div>
      <PageHeader title="Overview" />
      {query.error ? <ErrorNote message={query.error} /> : null}
      {query.loading && !data ? <p className="text-sm text-muted-foreground">Loading the desk…</p> : null}
      {data ? (
        <div className="space-y-6">
          {data.balance ? <BalanceCard balance={data.balance} /> : null}
          <div className="grid gap-3 md:grid-cols-3">
            <Stat label="Open tasks" value={String(data.openTasks)} hint={`${data.overdueTasks} overdue`} />
            <Stat label="Reviews waiting" value={String(data.pendingReviews)} hint="Pending or changes requested" />
            <div className="card p-4">
              <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Synced cash</p>
              {data.totals.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No transactions yet.</p> : null}
              {data.totals.map((row) => (
                <div key={row.currency} className="mt-3 space-y-1 text-sm">
                  <p className="flex items-baseline gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">In</span>
                    <Money amount={row.inflow} currency={row.currency} flow="in" />
                  </p>
                  <p className="flex items-baseline gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Out</span>
                    <Money amount={row.outflow} currency={row.currency} flow="out" />
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.9fr)]">
            <section className="card p-4">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">Upcoming deadlines</h2>
              {data.upcomingTasks.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">No dated tasks on the board.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {data.upcomingTasks.map((task) => (
                    <li key={task.id}>
                      <Link href={`/tasks?focus=${task.id}`} className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2 hover:bg-muted">
                        <span>
                          <span className="block text-sm text-foreground">{task.title}</span>
                          <span className="text-xs text-muted-foreground">{formatWhen(task.deadline)} · {task.assigneeName ?? "Unassigned"}</span>
                        </span>
                        <Badge tone={task.priority === "URGENT" || task.priority === "HIGH" ? "amber" : "zinc"}>{PRIORITY_LABEL[task.priority]}</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <RecentSync items={data.recentTransactions} />
          </div>
          {data.recentTransactions.length === 0 && data.openTasks === 0 ? (
            <EmptyState title="The desk is clear" body="Push a transfer from the companion app, or create a task from a meeting note." />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function BalanceCard({ balance }: { balance: DashboardDto["balance"] }) {
  const change = Number(balance.change30d);
  const rising = change >= 0;
  const Trend = rising ? TrendingUp : TrendingDown;
  return (
    <section className="card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-md bg-surface text-muted-foreground">
            <Wallet className="size-3.5" />
          </span>
          <h2 className="text-sm font-medium text-foreground">Balance</h2>
        </div>
        <span className="inline-flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="h-px w-4 bg-foreground" />
          Balance
        </span>
      </div>
      <div className="mt-4">
        <Money amount={balance.current} currency={balance.currency} className="text-3xl font-semibold tracking-tight sm:text-4xl" />
      </div>
      <p
        className={cx(
          "mt-3 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium",
          change === 0 ? "bg-secondary text-muted-foreground" : rising ? "bg-success-muted text-success-foreground" : "bg-destructive-muted text-destructive-foreground",
        )}
      >
        {change === 0 ? null : <Trend className="size-3.5" />}
        {change === 0 ? (
          "No change in 30 days"
        ) : (
          <>
            <Money amount={Math.abs(change)} currency={balance.currency} flow={rising ? "in" : "out"} className="text-xs" />
            <span>in 30 days</span>
          </>
        )}
      </p>
      <div className="mt-4">
        <BalanceChart series={balance.series} currency={balance.currency} />
      </div>
    </section>
  );
}

const categoryMark: Record<string, { icon: typeof Receipt; dot: string }> = {
  Travel: { icon: Bus, dot: "bg-info" },
  Software: { icon: Laptop, dot: "bg-info" },
  Payroll: { icon: Users, dot: "bg-warning" },
  Tax: { icon: Landmark, dot: "bg-warning" },
  Operations: { icon: Briefcase, dot: "bg-info" },
  "Professional services": { icon: Briefcase, dot: "bg-info" },
  "Client revenue": { icon: Wallet, dot: "bg-success" },
  Transfer: { icon: Repeat, dot: "bg-info" },
};

function RecentSync({ items }: { items: TransactionDto[] }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3">
        <div className="flex items-center gap-2">
          <Receipt className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-medium text-foreground">Recent</h2>
        </div>
        <Link href="/finance" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          Finance
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">The companion app has not pushed a transfer yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item) => {
            const mark = categoryMark[item.category ?? ""] ?? { icon: Receipt, dot: "bg-muted-foreground" };
            const Icon = mark.icon;
            const channel = item.channel === "MOBILE_MONEY" ? "Mobile money" : "Bank";
            return (
              <li key={item.id}>
                <Link href={`/finance/${item.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-muted-foreground">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{item.counterparty}</span>
                    <span className="block truncate text-xs text-muted-foreground">{recentWhen(item.occurredAt)} · {channel}</span>
                  </span>
                  {item.category ? (
                    <span className="hidden items-center gap-1.5 rounded-full bg-secondary px-2 py-1 text-xs text-foreground sm:inline-flex">
                      <span className={cx("size-1.5 rounded-[2px]", mark.dot)} />
                      {item.category}
                    </span>
                  ) : null}
                  <Money
                    amount={item.amount}
                    currency={item.currency}
                    flow={item.type === "IN" ? "in" : "out"}
                    className="text-sm"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function recentWhen(iso: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return `Today, ${time}`;
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`;
  return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${time}`;
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="card p-4">
      <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-3 text-2xl font-semibold tabular-nums tracking-[-0.01em] text-foreground lg:text-[26px]">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
