"use client";

import type { DocumentDetailDto, DocumentStatus, UserDto } from "@tensae/shared";
import { DOCUMENT_STATUSES } from "@tensae/shared";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, ErrorNote, Select } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { DOCUMENT_KIND_LABEL, DOCUMENT_STATUS_LABEL } from "@/lib/labels";

const statusTone = {
  PENDING: "amber",
  CHANGES_REQUESTED: "rose",
  APPROVED: "emerald",
} as const;

export function ReviewSidebar({
  document,
  users,
  onChanged,
}: {
  document: DocumentDetailDto;
  users: UserDto[];
  onChanged: () => void;
}) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function saveStatus(status: DocumentStatus): Promise<void> {
    setSaving(true);
    setError(null);
    try {
      await api(`/api/v1/documents/${document.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function saveReviewer(reviewerId: string): Promise<void> {
    setSaving(true);
    setError(null);
    try {
      await api(`/api/v1/documents/${document.id}`, {
        method: "PATCH",
        body: JSON.stringify({ reviewerId: reviewerId || null }),
      });
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function comment(): Promise<void> {
    if (!body.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api(`/api/v1/documents/${document.id}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: body.trim() }),
      });
      setBody("");
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside className="card flex h-full min-h-[32rem] flex-col">
      <div className="border-b border-border px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Review thread</p>
          <Badge tone={statusTone[document.status]}>{DOCUMENT_STATUS_LABEL[document.status]}</Badge>
        </div>
        <h2 className="mt-2 text-base font-semibold">{document.title}</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {DOCUMENT_KIND_LABEL[document.kind]} · uploaded by {document.uploader.name}
        </p>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Comments apply to the whole document. They are a discussion thread, not highlights on the file.
        </p>
        {document.transactionId ? (
          <Link href={`/finance/${document.transactionId}`} className="mt-3 inline-block text-xs text-success-foreground hover:text-foreground">
            Linked transaction
          </Link>
        ) : null}
      </div>
      <div className="space-y-3 border-b border-border px-4 py-4">
        {error ? <ErrorNote message={error} /> : null}
        <label className="block">
          <span className="label">Reviewer</span>
          <Select value={document.reviewer?.id ?? ""} onChange={(event) => void saveReviewer(event.target.value)} disabled={saving}>
            <option value="">Unassigned</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </Select>
        </label>
        <div className="flex flex-wrap gap-2">
          {DOCUMENT_STATUSES.map((status) => (
            <Button key={status} tone={status === document.status ? "primary" : "ghost"} disabled={saving} onClick={() => void saveStatus(status)}>
              {DOCUMENT_STATUS_LABEL[status]}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {document.comments.length === 0 ? <p className="text-sm text-muted-foreground">No comments yet.</p> : null}
        {document.comments.map((commentItem) => (
          <article key={commentItem.id} className="rounded-lg border border-border bg-white/70 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-foreground">{commentItem.author.name}</p>
              <p className="text-[11px] text-muted-foreground">{formatWhen(commentItem.createdAt)}</p>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-pretty text-sm leading-[1.55] tracking-[-0.01em] text-muted-foreground">{commentItem.body}</p>
          </article>
        ))}
      </div>
      <form
        className="border-t border-border p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void comment();
        }}
      >
        <textarea
          className="input min-h-20"
          placeholder="Add a document comment"
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        <Button className="mt-2" type="submit" disabled={saving || body.trim().length === 0}>
          Post comment
        </Button>
      </form>
    </aside>
  );
}
