"use client";

import type { MeetingDto } from "@tensae/shared";
import { useParams } from "next/navigation";
import { MeetingEditor } from "@/components/meetings/MeetingEditor";
import { ErrorNote } from "@/components/ui";
import { api } from "@/lib/api";
import { useQuery } from "@/lib/useQuery";

export default function MeetingPage() {
  const params = useParams<{ id: string }>();
  const query = useQuery(`meeting:${params.id}`, () => api<{ data: MeetingDto }>(`/api/v1/meetings/${params.id}`));

  if (query.error) return <ErrorNote message={query.error} />;
  if (!query.data) return <p className="text-sm text-muted-foreground">Loading minutes…</p>;
  return <MeetingEditor initial={query.data.data} />;
}
