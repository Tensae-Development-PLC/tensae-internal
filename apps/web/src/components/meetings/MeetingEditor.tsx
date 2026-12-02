"use client";

import type { MeetingDto } from "@tensae/shared";
import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button, ErrorNote, PageHeader, cx } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { fromLocalInput, toLocalInput } from "@/lib/format";
import { TASK_STATUS_LABEL } from "@/lib/labels";

type DraftPoint = { key: string; id?: string; body: string };

function pointsFromMeeting(meeting: MeetingDto | null): DraftPoint[] {
  if (!meeting || meeting.points.length === 0) return [{ key: "draft", body: "" }];
  return meeting.points.map((point) => ({ key: point.id, id: point.id, body: point.body }));
}

const lines = {
  backgroundImage: "repeating-linear-gradient(to bottom, transparent 0, transparent 31px, var(--border) 32px)",
  backgroundAttachment: "local" as const,
  lineHeight: "32px",
};

export function MeetingEditor({ initial }: { initial: MeetingDto | null }) {
  const router = useRouter();
  const [record, setRecord] = useState(initial);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [heldAt, setHeldAt] = useState(initial?.heldAt ? toLocalInput(initial.heldAt) : "");
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const [points, setPoints] = useState<DraftPoint[]>(() => pointsFromMeeting(initial));
  const [taskDraft, setTaskDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    if (!initial) setHeldAt(toLocalInput(new Date().toISOString()));
  }, [initial]);

  function updatePoint(key: string, body: string): void {
    setPoints((current) => current.map((point) => (point.key === key ? { ...point, body } : point)));
  }

  async function persist(nextPoints: DraftPoint[]): Promise<MeetingDto | null> {
    const when = fromLocalInput(heldAt);
    if (!title.trim() || !when) {
      setError("Write a meeting name and a date first");
      return null;
    }
    const payloadPoints = nextPoints
      .map((point) => ({ id: point.id, body: point.body.trim() }))
      .filter((point) => point.body.length > 0);
    setSaving(true);
    setError(null);
    try {
      if (!record) {
        const created = await api<{ data: MeetingDto }>("/api/v1/meetings", {
          method: "POST",
          body: JSON.stringify({ title: title.trim(), heldAt: when, summary, points: payloadPoints.map(({ body }) => ({ body })) }),
        });
        setRecord(created.data);
        setPoints(pointsFromMeeting(created.data));
        router.replace(`/meetings/${created.data.id}`);
        return created.data;
      }
      const updated = await api<{ data: MeetingDto }>(`/api/v1/meetings/${record.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: title.trim(),
          heldAt: when,
          summary,
          points: payloadPoints.map((point) => (point.id ? { id: point.id, body: point.body } : { body: point.body })),
        }),
      });
      setRecord(updated.data);
      setPoints(pointsFromMeeting(updated.data));
      return updated.data;
    } catch (caught) {
      setError(errorMessage(caught));
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function createTask(source: DraftPoint[], point: DraftPoint): Promise<void> {
    const body = point.body.trim();
    if (!body) return;
    setBusyKey(point.key);
    const saved = await persist(source);
    if (!saved) {
      setBusyKey(null);
      return;
    }
    const match = saved.points.find((item) => item.id === point.id && !item.task)
      ?? [...saved.points].reverse().find((item) => item.body === body && !item.task);
    if (!match || match.task) {
      setBusyKey(null);
      return;
    }
    try {
      await api(`/api/v1/meetings/${saved.id}/points/${match.id}/tasks`, {
        method: "POST",
        body: JSON.stringify({ title: body }),
      });
      const updated = await api<{ data: MeetingDto }>(`/api/v1/meetings/${saved.id}`);
      setRecord(updated.data);
      setPoints(pointsFromMeeting(updated.data));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyKey(null);
    }
  }

  async function addTaskFromSide(event: FormEvent): Promise<void> {
    event.preventDefault();
    const body = taskDraft.trim();
    if (!body) return;
    const draft: DraftPoint = { key: crypto.randomUUID(), body };
    const next = [...points.filter((point) => point.body.trim().length > 0), draft];
    setTaskDraft("");
    await createTask(next, draft);
  }

  async function removeMeeting(): Promise<void> {
    if (!record) return;
    setSaving(true);
    try {
      await api(`/api/v1/meetings/${record.id}`, { method: "DELETE" });
      router.push("/meetings");
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  }

  const tasks = (record?.points ?? []).filter((point) => point.task);

  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[36rem] flex-col">
      <PageHeader
        title={record ? title || record.title : "Add meeting"}
        action={
          <div className="flex gap-2">
            {record ? (
              <Button tone="danger" onClick={() => void removeMeeting()} disabled={saving}>
                Delete
              </Button>
            ) : null}
            <Button onClick={() => void persist(points)} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        }
      />
      {error ? <div className="mb-3"><ErrorNote message={error} /></div> : null}
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="flex flex-wrap items-end gap-6 border-b border-border px-6 py-4">
            <label className="shrink-0">
              <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Date</span>
              <input
                type="datetime-local"
                value={heldAt}
                onChange={(event) => setHeldAt(event.target.value)}
                className="mt-1 block bg-transparent text-sm text-foreground outline-none"
              />
            </label>
            <label className="min-w-[12rem] flex-1">
              <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Meeting</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Meeting name"
                className="mt-1 block w-full bg-transparent text-2xl font-semibold tracking-tight text-foreground outline-none placeholder:text-muted-foreground/50"
              />
            </label>
          </div>
          <textarea
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="Write the notes here."
            className="min-h-40 w-full flex-1 resize-none bg-transparent px-6 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground/60"
            style={lines}
          />
          <div className="border-t border-border px-6 py-3">
            <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Tasks on this page</p>
            <ul className="space-y-1">
              {points.map((point) => {
                const saved = record?.points.find((item) => item.id === point.id) ?? null;
                const done = Boolean(saved?.task);
                return (
                  <li key={point.key} className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={done ? "Already a task" : "Make this a task"}
                      disabled={done || busyKey === point.key}
                      onClick={() => void createTask(points, point)}
                      className={cx(
                        "grid size-5 shrink-0 place-items-center rounded border",
                        done ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-transparent hover:border-primary",
                      )}
                    >
                      <Check className="size-3" />
                    </button>
                    <input
                      value={point.body}
                      onChange={(event) => updatePoint(point.key, event.target.value)}
                      placeholder="An action from these notes"
                      className={cx(
                        "min-w-0 flex-1 bg-transparent py-1 text-sm text-foreground outline-none placeholder:text-muted-foreground/60",
                        done && "text-muted-foreground line-through",
                      )}
                    />
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              onClick={() => setPoints((current) => [...current, { key: crypto.randomUUID(), body: "" }])}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <Plus className="size-3.5" />
              Add a line
            </button>
          </div>
        </section>
        <aside className="card flex min-h-0 flex-col p-3">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">Tasks</h2>
          <p className="mt-1 text-xs text-muted-foreground">Check a line on the page, or add one here. It stays linked to this meeting.</p>
          <form onSubmit={(event) => void addTaskFromSide(event)} className="mt-3 flex gap-2">
            <input
              value={taskDraft}
              onChange={(event) => setTaskDraft(event.target.value)}
              placeholder="New task"
              className="input min-w-0 flex-1"
            />
            <Button tone="accent" type="submit" disabled={saving || busyKey !== null}>
              Add
            </Button>
          </form>
          <ul className="mt-3 min-h-0 flex-1 space-y-1.5 overflow-y-auto">
            {tasks.length === 0 ? <li className="text-sm text-muted-foreground">No tasks from this meeting yet.</li> : null}
            {tasks.map((point) => (
              <li key={point.id}>
                <Link href={`/tasks?focus=${point.task?.id}`} className="block rounded-lg bg-surface px-3 py-2 hover:bg-muted">
                  <span className="block truncate text-sm font-medium text-foreground">{point.task?.title}</span>
                  <span className="text-xs text-muted-foreground">{point.task ? TASK_STATUS_LABEL[point.task.status] : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
