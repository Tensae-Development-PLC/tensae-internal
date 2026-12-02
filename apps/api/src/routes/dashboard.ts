import { Router } from "express";
import { asyncHandler } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { toTransaction, transactionInclude } from "../serializers";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const [grouped, openTasks, overdueTasks, pendingReviews, recent, upcoming] = await Promise.all([
      prisma.transaction.groupBy({
        by: ["currency", "type"],
        _sum: { amount: true },
      }),
      prisma.task.count({ where: { status: { not: "DONE" } } }),
      prisma.task.count({
        where: { status: { not: "DONE" }, deadline: { lt: now } },
      }),
      prisma.document.count({ where: { status: { in: ["PENDING", "CHANGES_REQUESTED"] } } }),
      prisma.transaction.findMany({
        include: transactionInclude,
        orderBy: { occurredAt: "desc" },
        take: 6,
      }),
      prisma.task.findMany({
        where: { status: { not: "DONE" }, deadline: { not: null } },
        select: {
          id: true,
          title: true,
          deadline: true,
          priority: true,
          status: true,
          assignee: { select: { name: true } },
        },
        orderBy: { deadline: "asc" },
        take: 6,
      }),
    ]);

    const totals = new Map<string, { currency: string; inflow: number; outflow: number }>();
    for (const row of grouped) {
      const current = totals.get(row.currency) ?? { currency: row.currency, inflow: 0, outflow: 0 };
      const amount = Number(row._sum.amount ?? 0);
      if (row.type === "IN") current.inflow += amount;
      else current.outflow += amount;
      totals.set(row.currency, current);
    }

    const currency = totals.has("ETB") ? "ETB" : ([...totals.keys()][0] ?? "ETB");
    const ledger = await prisma.transaction.findMany({
      where: { currency },
      select: { amount: true, type: true, occurredAt: true },
      orderBy: { occurredAt: "asc" },
    });
    const balance = buildBalance(currency, ledger);

    res.json({
      data: {
        totals: [...totals.values()].map((row) => ({
          currency: row.currency,
          inflow: row.inflow.toFixed(2),
          outflow: row.outflow.toFixed(2),
        })),
        balance,
        openTasks,
        overdueTasks,
        pendingReviews,
        recentTransactions: recent.map(toTransaction),
        upcomingTasks: upcoming.flatMap((task) =>
          task.deadline
            ? [
                {
                  id: task.id,
                  title: task.title,
                  deadline: task.deadline.toISOString(),
                  priority: task.priority,
                  status: task.status,
                  assigneeName: task.assignee?.name ?? null,
                },
              ]
            : [],
        ),
      },
    });
  }),
);

const WINDOW_DAYS = 30;

function dayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return startOfDay(next);
}

function buildBalance(
  currency: string,
  ledger: { amount: { toString(): string }; type: "IN" | "OUT"; occurredAt: Date }[],
) {
  const today = startOfDay(new Date());
  const start = addDays(today, -(WINDOW_DAYS - 1));
  const startKey = dayKey(start);
  let balance = 0;
  let index = 0;
  while (index < ledger.length && dayKey(ledger[index].occurredAt) < startKey) {
    balance += signed(ledger[index]);
    index += 1;
  }
  const opening = balance;
  const series: { date: string; balance: string }[] = [];
  for (let offset = 0; offset < WINDOW_DAYS; offset += 1) {
    const key = dayKey(addDays(start, offset));
    while (index < ledger.length && dayKey(ledger[index].occurredAt) === key) {
      balance += signed(ledger[index]);
      index += 1;
    }
    series.push({ date: key, balance: balance.toFixed(2) });
  }
  const current = balance;
  return {
    currency,
    current: current.toFixed(2),
    change30d: (current - opening).toFixed(2),
    series,
  };
}

function signed(row: { amount: { toString(): string }; type: "IN" | "OUT" }): number {
  const amount = Number(row.amount.toString());
  return row.type === "IN" ? amount : -amount;
}
