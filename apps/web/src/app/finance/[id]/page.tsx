"use client";

import type { DocumentDto, DocumentKind, TransactionDto, UserDto, ListDto } from "@tensae/shared";
import { CATEGORIES, DOCUMENT_KINDS } from "@tensae/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Money } from "@/components/Money";
import { Badge, Button, ErrorNote, Field, PageHeader, Select } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { DOCUMENT_KIND_LABEL } from "@/lib/labels";
import { useQuery } from "@/lib/useQuery";

type Detail = { data: TransactionDto; documents: DocumentDto[] };

export default function FinanceDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const query = useQuery(`tx:${id}`, () => api<Detail>(`/api/v1/transactions/${id}`));
  const users = useQuery("users", () => api<ListDto<UserDto>>("/api/v1/users"));
  const transaction = query.data?.data;
  const [category, setCategory] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [kind, setKind] = useState<DocumentKind>("VAT_RECEIPT");
  const [title, setTitle] = useState("");
  const [reviewerId, setReviewerId] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const categoryValue = category ?? transaction?.category ?? "";
  const notesValue = notes ?? transaction?.notes ?? "";

  async function enrich(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api(`/api/v1/transactions/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          category: categoryValue.trim() ? categoryValue.trim() : null,
          notes: notesValue.trim() ? notesValue : null,
        }),
      });
      setCategory(null);
      setNotes(null);
      await query.reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function upload(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!file) {
      setError("Choose a receipt, invoice, or bank slip");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("title", title || file.name);
      body.set("kind", kind);
      body.set("transactionId", id);
      if (reviewerId) body.set("reviewerId", reviewerId);
      await api("/api/v1/documents", { method: "POST", body });
      setFile(null);
      setTitle("");
      await query.reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={transaction?.counterparty ?? "Transaction"}
        action={
          <Link href="/finance" className="text-sm text-muted-foreground hover:text-foreground">
            Back to ledger
          </Link>
        }
      />
      {query.error ? <ErrorNote message={query.error} /> : null}
      {error ? <div className="mb-4"><ErrorNote message={error} /></div> : null}
      {transaction ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <Money
                amount={transaction.amount}
                currency={transaction.currency}
                flow={transaction.type === "IN" ? "in" : "out"}
                className="text-2xl lg:text-[26px]"
              />
              <Badge tone={transaction.syncStatus === "ENRICHED" ? "emerald" : "zinc"}>
                {transaction.syncStatus === "ENRICHED" ? "Enriched" : "Received"}
              </Badge>
            </div>
            <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
              <Meta label="When" value={formatWhen(transaction.occurredAt)} />
              <Meta label="Channel" value={transaction.channel === "MOBILE_MONEY" ? "Mobile money" : "Bank"} />
              <Meta label="External id" value={transaction.externalId} />
              <Meta label="Reference" value={transaction.reference ?? "—"} />
              <Meta label="Account" value={transaction.counterpartyAccount ?? "—"} />
              <Meta label="Enriched by" value={transaction.enrichedBy?.name ?? "—"} />
            </dl>
            <form onSubmit={(event) => void enrich(event)} className="mt-6 space-y-3 border-t border-border pt-5">
              <Field label="Category">
                <input className="input" list="categories" value={categoryValue} onChange={(event) => setCategory(event.target.value)} />
                <datalist id="categories">
                  {CATEGORIES.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </Field>
              <Field label="Notes">
                <textarea className="input min-h-24" value={notesValue} onChange={(event) => setNotes(event.target.value)} />
              </Field>
              <Button type="submit" disabled={saving}>
                Save enrichment
              </Button>
            </form>
          </section>
          <section className="card p-5">
            <h2 className="text-sm font-medium">Supporting documents</h2>
            <ul className="mt-3 space-y-2">
              {query.data?.documents.length === 0 ? <li className="text-sm text-muted-foreground">No receipt or slip attached.</li> : null}
              {query.data?.documents.map((document) => (
                <li key={document.id}>
                  <Link href={`/documents/${document.id}`} className="block rounded-lg bg-surface px-3 py-2 text-sm hover:bg-muted">
                    <span className="text-foreground">{document.title}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{DOCUMENT_KIND_LABEL[document.kind]}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <form onSubmit={(event) => void upload(event)} className="mt-4 space-y-3 border-t border-border pt-4">
              <Field label="Title">
                <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="VAT receipt" />
              </Field>
              <Field label="Kind">
                <Select value={kind} onChange={(event) => setKind(event.target.value as DocumentKind)}>
                  {DOCUMENT_KINDS.map((item) => (
                    <option key={item} value={item}>
                      {DOCUMENT_KIND_LABEL[item]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Reviewer">
                <Select value={reviewerId} onChange={(event) => setReviewerId(event.target.value)}>
                  <option value="">Assign later</option>
                  {users.data?.data.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="File">
                <input className="input" type="file" accept="application/pdf,image/*" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
              </Field>
              <Button type="submit" tone="ghost" disabled={saving}>
                Attach to this transaction
              </Button>
            </form>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface px-3 py-2">
      <dt className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-all tracking-[-0.01em] text-foreground">{value}</dd>
    </div>
  );
}
