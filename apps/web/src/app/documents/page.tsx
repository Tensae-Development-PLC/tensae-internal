"use client";

import type { DocumentDto, DocumentKind, DocumentStatus, ListDto, UserDto } from "@tensae/shared";
import { DOCUMENT_KINDS, DOCUMENT_STATUSES } from "@tensae/shared";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, EmptyState, ErrorNote, Field, Modal, PageHeader, Select } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { DOCUMENT_KIND_LABEL, DOCUMENT_STATUS_LABEL } from "@/lib/labels";
import { useQuery } from "@/lib/useQuery";

const statusTone = {
  PENDING: "amber",
  CHANGES_REQUESTED: "rose",
  APPROVED: "emerald",
} as const;

export default function DocumentsPage() {
  const [status, setStatus] = useState<"" | DocumentStatus>("");
  const [kind, setKind] = useState<"" | DocumentKind>("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const users = useQuery("doc-users", () => api<ListDto<UserDto>>("/api/v1/users"));
  const key = `docs:${status}:${kind}:${q}`;
  const query = useQuery(key, () => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (kind) params.set("kind", kind);
    if (q.trim()) params.set("q", q.trim());
    return api<ListDto<DocumentDto>>(`/api/v1/documents?${params.toString()}`);
  });

  return (
    <div>
      <PageHeader
        title="Documents"
        action={
          <Button tone="accent" onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            Add document
          </Button>
        }
      />
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_180px_180px]">
        <input className="input" placeholder="Search title or file name" value={q} onChange={(event) => setQ(event.target.value)} />
        <Select value={status} onChange={(event) => setStatus(event.target.value as "" | DocumentStatus)}>
          <option value="">Any status</option>
          {DOCUMENT_STATUSES.map((item) => (
            <option key={item} value={item}>{DOCUMENT_STATUS_LABEL[item]}</option>
          ))}
        </Select>
        <Select value={kind} onChange={(event) => setKind(event.target.value as "" | DocumentKind)}>
          <option value="">Any kind</option>
          {DOCUMENT_KINDS.map((item) => (
            <option key={item} value={item}>{DOCUMENT_KIND_LABEL[item]}</option>
          ))}
        </Select>
      </div>
      {query.error ? <ErrorNote message={query.error} /> : null}
      {query.data && query.data.data.length === 0 ? (
        <EmptyState title="No documents" body="Upload a VAT receipt, invoice, bank slip, or scan to start a review." />
      ) : null}
      <div className="grid gap-3">
        {query.data?.data.map((document) => (
          <Link key={document.id} href={`/documents/${document.id}`} className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted">
            <span>
              <span className="block text-sm font-medium text-foreground">{document.title}</span>
              <span className="text-xs text-muted-foreground">
                {DOCUMENT_KIND_LABEL[document.kind]} · {document.fileName} · {formatWhen(document.updatedAt)}
              </span>
            </span>
            <span className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{document.reviewer ? document.reviewer.name : "No reviewer"}</span>
              <Badge tone={statusTone[document.status]}>{DOCUMENT_STATUS_LABEL[document.status]}</Badge>
            </span>
          </Link>
        ))}
      </div>
      <UploadModal
        open={open}
        users={users.data?.data ?? []}
        onClose={() => setOpen(false)}
        onSaved={() => {
          setOpen(false);
          void query.reload();
        }}
      />
    </div>
  );
}

function UploadModal({
  open,
  users,
  onClose,
  onSaved,
}: {
  open: boolean;
  users: UserDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DocumentKind>("VAT_RECEIPT");
  const [reviewerId, setReviewerId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!file || !title.trim()) {
      setError("Title and file are required");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("title", title.trim());
      body.set("kind", kind);
      body.set("file", file);
      if (reviewerId) body.set("reviewerId", reviewerId);
      await api("/api/v1/documents", { method: "POST", body });
      setTitle("");
      setFile(null);
      onSaved();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title="Upload document" onClose={onClose}>
      <form className="space-y-3" onSubmit={(event) => void submit(event)}>
        {error ? <ErrorNote message={error} /> : null}
        <Field label="Title">
          <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Kind">
          <Select value={kind} onChange={(event) => setKind(event.target.value as DocumentKind)}>
            {DOCUMENT_KINDS.map((item) => (
              <option key={item} value={item}>{DOCUMENT_KIND_LABEL[item]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Reviewer">
          <Select value={reviewerId} onChange={(event) => setReviewerId(event.target.value)}>
            <option value="">Assign later</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>{user.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="PDF or image">
          <input className="input" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/gif" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </Field>
        <Button type="submit" disabled={saving}>{saving ? "Uploading…" : "Add"}</Button>
      </form>
    </Modal>
  );
}
