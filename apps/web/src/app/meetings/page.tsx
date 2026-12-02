"use client";

import type { ListDto, MeetingDto } from "@tensae/shared";
import { Plus } from "lucide-react";
import Link from "next/link";
import { Button, EmptyState, ErrorNote, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { useQuery } from "@/lib/useQuery";

export default function MeetingsPage() {
  const query = useQuery("meetings", () => api<ListDto<MeetingDto>>("/api/v1/meetings"));

  return (
    <div>
      <PageHeader
        title="Meetings"
        action={
          <Link href="/meetings/new">
            <Button tone="accent">
              <Plus className="size-4" />
              Add meeting
            </Button>
          </Link>
        }
      />
      {query.error ? <ErrorNote message={query.error} /> : null}
      {query.data && query.data.data.length === 0 ? (
        <EmptyState title="No minutes yet" body="Start this week's note and convert the action items as you go." />
      ) : null}
      <div className="grid gap-3">
        {query.data?.data.map((meeting) => {
          const generated = meeting.points.filter((point) => point.task).length;
          return (
            <Link key={meeting.id} href={`/meetings/${meeting.id}`} className="card flex items-center justify-between gap-4 px-4 py-4 hover:bg-muted">
              <span>
                <span className="block text-sm font-medium text-foreground">{meeting.title}</span>
                <span className="text-xs text-muted-foreground">{formatWhen(meeting.heldAt)} · {meeting.createdBy.name}</span>
              </span>
              <span className="text-xs text-muted-foreground">{generated}/{meeting.points.length} tasks</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
