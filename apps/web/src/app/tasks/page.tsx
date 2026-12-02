"use client";

import type { ListDto, TaskDto, TaskPriority, TaskStatus, UserDto } from "@tensae/shared";
import { TASK_PRIORITIES, TASK_STATUSES } from "@tensae/shared";
import { MapPin, Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { TaskFormModal } from "@/components/tasks/TaskFormModal";
import { Badge, Button, EmptyState, ErrorNote, InlineLock, PageHeader, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { PRIORITY_LABEL, TASK_STATUS_LABEL } from "@/lib/labels";
import { useQuery } from "@/lib/useQuery";

const priorityTone = {
  LOW: "zinc",
  MEDIUM: "sky",
  HIGH: "amber",
  URGENT: "rose",
} as const;

function TasksScreen() {
  const search = useSearchParams();
  const focus = search.get("focus");
  const [view, setView] = useState<"board" | "list">("board");
  const [status, setStatus] = useState<"" | TaskStatus>("");
  const [priority, setPriority] = useState<"" | TaskPriority>("");
  const [assigneeId, setAssigneeId] = useState("");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<TaskDto | null>(null);
  const [selected, setSelected] = useState<TaskDto | null>(null);
  const users = useQuery("task-users", () => api<ListDto<UserDto>>("/api/v1/users"));
  const key = `tasks:${status}:${priority}:${assigneeId}:${q}`;
  const query = useQuery(key, () => {
    const params = new URLSearchParams({ limit: "100" });
    if (status) params.set("status", status);
    if (priority) params.set("priority", priority);
    if (assigneeId) params.set("assigneeId", assigneeId);
    if (q.trim()) params.set("q", q.trim());
    return api<ListDto<TaskDto>>(`/api/v1/tasks?${params.toString()}`);
  });

  const tasks = query.data?.data ?? [];
  const focused = useMemo(() => tasks.find((task) => task.id === focus) ?? null, [tasks, focus]);
  const openTask = selected ?? focused;

  async function move(id: string, next: TaskStatus): Promise<void> {
    await api(`/api/v1/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ status: next }) });
    await query.reload();
  }

  return (
    <div>
      <PageHeader
        title="Tasks"
        action={
          <Button tone="accent" onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            Add task
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input w-full sm:max-w-xs" placeholder="Search tasks" value={q} onChange={(event) => setQ(event.target.value)} />
        <Select className="w-full sm:max-w-[160px]" value={status} onChange={(event) => setStatus(event.target.value as "" | TaskStatus)}>
          <option value="">Any status</option>
          {TASK_STATUSES.map((item) => (
            <option key={item} value={item}>{TASK_STATUS_LABEL[item]}</option>
          ))}
        </Select>
        <Select className="w-full sm:max-w-[150px]" value={priority} onChange={(event) => setPriority(event.target.value as "" | TaskPriority)}>
          <option value="">Any priority</option>
          {TASK_PRIORITIES.map((item) => (
            <option key={item} value={item}>{PRIORITY_LABEL[item]}</option>
          ))}
        </Select>
        <Select className="w-full sm:max-w-[180px]" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
          <option value="">Anyone</option>
          {users.data?.data.map((user) => (
            <option key={user.id} value={user.id}>{user.name}</option>
          ))}
        </Select>
        <div className="flex rounded-lg bg-surface-secondary p-1 sm:ml-auto">
          <button type="button" className={view === "board" ? "rounded-md bg-card px-3 py-1 text-xs text-foreground" : "px-3 py-1 text-xs text-muted-foreground"} onClick={() => setView("board")}>Board</button>
          <button type="button" className={view === "list" ? "rounded-md bg-card px-3 py-1 text-xs text-foreground" : "px-3 py-1 text-xs text-muted-foreground"} onClick={() => setView("list")}>List</button>
        </div>
      </div>
      {query.error ? <ErrorNote message={query.error} /> : null}
      {query.loading ? <p className="text-sm text-muted-foreground">Loading tasks…</p> : null}
      {!query.loading && tasks.length === 0 ? (
        <EmptyState title="No tasks in this view" body="Create one here, or convert a discussion point from the weekly minutes." />
      ) : null}
      {view === "board" && tasks.length > 0 ? (
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-4">
          {TASK_STATUSES.map((column) => (
            <section
              key={column}
              className="w-72 shrink-0 snap-start rounded-xl bg-surface-secondary p-2 md:w-auto md:min-w-0 md:shrink"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                const id = event.dataTransfer.getData("text/task-id");
                if (id) void move(id, column);
              }}
            >
              <header className="flex items-center justify-between px-2 py-2">
                <h2 className="text-xs uppercase tracking-[0.14em] text-muted-foreground">{TASK_STATUS_LABEL[column]}</h2>
                <span className="text-xs text-muted-foreground">{tasks.filter((task) => task.status === column).length}</span>
              </header>
              <div className="space-y-2">
                {tasks.filter((task) => task.status === column).map((task) => (
                  <TaskCard key={task.id} task={task} onOpen={() => setSelected(task)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : null}
      {view === "list" && tasks.length > 0 ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-surface text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Task</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Priority</th>
                <th className="px-4 py-3 font-medium">Deadline</th>
                <th className="px-4 py-3 font-medium">Assignee</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <tr key={task.id} className="cursor-pointer border-b border-border last:border-0 hover:bg-muted" onClick={() => setSelected(task)}>
                  <td className="px-4 py-3 text-foreground">{task.title}</td>
                  <td className="px-4 py-3 text-muted-foreground">{TASK_STATUS_LABEL[task.status]}</td>
                  <td className="px-4 py-3"><Badge tone={priorityTone[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge></td>
                  <td className="px-4 py-3 text-muted-foreground">{formatWhen(task.deadline)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{task.assignee?.name ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {openTask && !creating ? (
        <aside className="card mt-4 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{openTask.title}</h2>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{openTask.description || "No description."}</p>
            </div>
            <Button tone="ghost" onClick={() => setEditing(openTask)}>Edit</Button>
          </div>
          <div className="mt-4 grid gap-3 text-sm text-muted-foreground sm:grid-cols-2">
            <p>Deadline: {formatWhen(openTask.deadline)}</p>
            <p>Assignee: {openTask.assignee?.name ?? "Unassigned"}</p>
            <p>
              Location:{" "}
              {openTask.mapsUrl ? (
                <a className="text-success-foreground" href={openTask.mapsUrl} target="_blank" rel="noreferrer">{openTask.locationLabel || "Google Maps"}</a>
              ) : openTask.locationLat && openTask.locationLng ? (
                <span className="font-mono">{openTask.locationLat}, {openTask.locationLng}</span>
              ) : (
                "None"
              )}
            </p>
            <p>
              Source:{" "}
              {openTask.meeting ? <Link className="text-success-foreground" href={`/meetings/${openTask.meeting.id}`}>{openTask.meeting.title}</Link> : "Created directly"}
            </p>
          </div>
          {openTask.documents.length > 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Documents: {openTask.documents.map((item) => item.title).join(", ")}</p>
          ) : null}
          {openTask.transactions.length > 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Transactions: {openTask.transactions.map((item) => item.counterparty).join(", ")}
            </p>
          ) : null}
        </aside>
      ) : null}
      <TaskFormModal
        open={creating || Boolean(editing)}
        task={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSaved={() => void query.reload()}
      />
    </div>
  );
}

function TaskCard({ task, onOpen }: { task: TaskDto; onOpen: () => void }) {
  const overdue = task.deadline ? new Date(task.deadline).getTime() < Date.now() && task.status !== "DONE" : false;
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => event.dataTransfer.setData("text/task-id", task.id)}
      onClick={onOpen}
      className="w-full rounded-lg bg-card px-3 py-3 text-left hover:bg-muted"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-foreground">{task.title}</p>
        {task.locationLat || task.mapsUrl ? (
          <InlineLock>
            <MapPin className="size-[0.82em] align-[-0.06em] text-success-foreground" />
          </InlineLock>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Badge tone={priorityTone[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge>
        <span className={overdue ? "text-[11px] text-destructive-foreground" : "text-[11px] text-muted-foreground"}>{formatWhen(task.deadline)}</span>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{task.assignee?.name ?? "Unassigned"}</p>
    </button>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading tasks…</p>}>
      <TasksScreen />
    </Suspense>
  );
}
