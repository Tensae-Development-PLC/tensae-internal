"use client";

import type { DocumentDetailDto, ListDto, UserDto } from "@tensae/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ReviewSidebar } from "@/components/documents/ReviewSidebar";
import { ErrorNote, PageHeader } from "@/components/ui";
import { api, apiBlob } from "@/lib/api";
import { useQuery } from "@/lib/useQuery";

export default function DocumentReviewPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const query = useQuery(`doc:${id}`, () => api<{ data: DocumentDetailDto }>(`/api/v1/documents/${id}`));
  const users = useQuery("review-users", () => api<ListDto<UserDto>>("/api/v1/users"));
  const document = query.data?.data;
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (!document?.id) return;
    let url: string | null = null;
    let cancelled = false;
    setPreviewUrl(null);
    setPreviewError(null);
    void apiBlob(`/api/v1/documents/${document.id}/content`)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPreviewError("The file could not be loaded from storage.");
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [document?.id]);

  const isImage = document?.mimeType.startsWith("image/");
  const isPdf = document?.mimeType === "application/pdf";

  return (
    <div>
      <PageHeader
        title={document?.title ?? "Document"}
        action={
          <Link href="/documents" className="text-sm text-muted-foreground hover:text-foreground">
            All documents
          </Link>
        }
      />
      {query.error ? <ErrorNote message={query.error} /> : null}
      {document ? (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section className="card min-h-[32rem] overflow-hidden bg-surface">
            {previewError ? <p className="p-6 text-sm text-destructive-foreground">{previewError}</p> : null}
            {!previewUrl && !previewError ? <p className="p-6 text-sm text-muted-foreground">Loading file…</p> : null}
            {previewUrl && isImage ? <img src={previewUrl} alt={document.title} className="max-h-[75vh] w-full object-contain" /> : null}
            {previewUrl && isPdf ? <iframe title={document.title} src={previewUrl} className="h-[75vh] w-full" /> : null}
            {previewUrl && !isImage && !isPdf ? (
              <div className="p-6 text-sm text-muted-foreground">
                <p>Preview is not available for this file type.</p>
                <a className="mt-3 inline-block text-success-foreground" href={previewUrl} download={document.fileName}>Download {document.fileName}</a>
              </div>
            ) : null}
          </section>
          <ReviewSidebar document={document} users={users.data?.data ?? []} onChanged={() => void query.reload()} />
        </div>
      ) : null}
    </div>
  );
}
