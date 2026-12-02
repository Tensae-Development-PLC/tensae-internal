"use client";

import type { ListDto, SyncStatus, TransactionDto, TransactionType } from "@tensae/shared";
import Link from "next/link";
import { useState } from "react";
import { Money } from "@/components/Money";
import { Badge, EmptyState, ErrorNote, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { useQuery } from "@/lib/useQuery";

export default function FinancePage() {
  const [type, setType] = useState<"" | TransactionType>("");
  const [syncStatus, setSyncStatus] = useState<"" | SyncStatus>("");
  const [q, setQ] = useState("");
  const key = `finance:${type}:${syncStatus}:${q}`;
  const query = useQuery(key, () => {
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (syncStatus) params.set("syncStatus", syncStatus);
    if (q.trim()) params.set("q", q.trim());
    return api<ListDto<TransactionDto>>(`/api/v1/transactions?${params.toString()}`);
  });

  return (
    <div>
      <PageHeader title="Finance" />
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_160px_180px]">
        <input className="input" placeholder="Search counterparty, reference, category" value={q} onChange={(event) => setQ(event.target.value)} />
        <Select value={type} onChange={(event) => setType(event.target.value as "" | TransactionType)}>
          <option value="">All directions</option>
          <option value="IN">In</option>
          <option value="OUT">Out</option>
        </Select>
        <Select value={syncStatus} onChange={(event) => setSyncStatus(event.target.value as "" | SyncStatus)}>
          <option value="">All sync states</option>
          <option value="RECEIVED">Received</option>
          <option value="ENRICHED">Enriched</option>
        </Select>
      </div>
      {query.error ? <ErrorNote message={query.error} /> : null}
      {query.loading ? <p className="text-sm text-muted-foreground">Loading the ledger…</p> : null}
      {query.data && query.data.data.length === 0 ? (
        <EmptyState title="Nothing synced yet" body="When the companion app posts a signed payload to /api/v1/transactions/sync, it will land in this list." />
      ) : null}
      {query.data && query.data.data.length > 0 ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-surface text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Counterparty</th>
                <th className="px-4 py-3 font-medium">Channel</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Sync</th>
              </tr>
            </thead>
            <tbody>
              {query.data.data.map((item) => (
                <tr key={item.id} className="border-b border-border last:border-0 hover:bg-muted">
                  <td className="px-4 py-3 text-muted-foreground">{formatWhen(item.occurredAt)}</td>
                  <td className="px-4 py-3">
                    <Link href={`/finance/${item.id}`} className="font-medium tracking-[-0.01em] text-foreground">
                      {item.counterparty}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{item.channel === "MOBILE_MONEY" ? "Mobile money" : "Bank"}</td>
                  <td className="px-4 py-3">
                    <Money
                      amount={item.amount}
                      currency={item.currency}
                      flow={item.type === "IN" ? "in" : "out"}
                    />
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{item.category ?? "—"}</td>
                  <td className="px-4 py-3">
                    <Badge tone={item.syncStatus === "ENRICHED" ? "emerald" : "zinc"}>{item.syncStatus === "ENRICHED" ? "Enriched" : "Received"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
