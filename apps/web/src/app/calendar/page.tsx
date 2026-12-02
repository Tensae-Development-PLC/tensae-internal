"use client";

import type { CalendarDto, ListDto, MilestoneDto, TaskDto, TaskStatus } from "@tensae/shared";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button, ErrorNote, Field, Modal, PageHeader, cx } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { dayKey, formatWhen, fromLocalInput, initials } from "@/lib/format";
import { TASK_STATUS_LABEL } from "@/lib/labels";
import { useQuery } from "@/lib/useQuery";

const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type DayBucket = {
  tasks: CalendarDto["tasks"];
  meetings: CalendarDto["meetings"];
  milestones: MilestoneDto[];
};

type Selection = { kind: "task" | "meeting" | "milestone"; id: string } | null;

export default function CalendarPage() {
  const [cursor, setCursor] = useState<Date | null>(null);
  const [selected, setSelected] = useState("");
  const [focus, setFocus] = useState<Selection>(null);
  const [pickerDay, setPickerDay] = useState<string | null>(null);
  const [pickerAnchor, setPickerAnchor] = useState<Anchor | null>(null);
  const [placingId, setPlacingId] = useState<string | null>(null);
  const [milestoneOpen, setMilestoneOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [occursAt, setOccursAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();

  useEffect(() => {
    const today = new Date();
    setCursor(today);
    setSelected(dayKey(today));
  }, []);

  const monthDays = useMemo(() => (cursor ? buildMonth(cursor) : []), [cursor]);
  const slots = useMemo(() => (cursor ? monthGrid(cursor) : Array.from({ length: 42 }, () => null)), [cursor]);
  const from = monthDays[0] ?? cursor ?? new Date();
  const to = monthDays[monthDays.length - 1] ?? from;
  const rangeKey = cursor ? `${dayKey(from)}:${dayKey(to)}` : "pending";
  const query = useQuery(rangeKey, async () => {
    if (!cursor) return { data: { tasks: [], meetings: [], milestones: [] } };
    const start = new Date(from);
    start.setHours(0, 0, 0, 0);
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);
    const params = new URLSearchParams({ from: start.toISOString(), to: end.toISOString() });
    return api<{ data: CalendarDto }>(`/api/v1/calendar?${params.toString()}`);
  });
  const tasksQuery = useQuery("calendar-tasks", () => api<ListDto<TaskDto>>("/api/v1/tasks"));

  const events = query.data?.data;
  const byDay = useMemo(() => groupEvents(events), [events]);
  const agenda = byDay.get(selected);
  const deadlines = useMemo(() => upcomingDeadlines(tasksQuery.data?.data ?? []), [tasksQuery.data]);

  if (!cursor) return <p className="text-sm text-muted-foreground">Loading the calendar…</p>;

  async function addMilestone(event: FormEvent): Promise<void> {
    event.preventDefault();
    const when = fromLocalInput(occursAt);
    if (!title.trim() || !when) {
      setError("Milestone title and time are required");
      return;
    }
    setError(null);
    try {
      await api("/api/v1/milestones", { method: "POST", body: JSON.stringify({ title: title.trim(), occursAt: when, description: "" }) });
      setTitle("");
      setOccursAt("");
      setMilestoneOpen(false);
      await query.reload();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function removeMilestone(id: string): Promise<void> {
    await api(`/api/v1/milestones/${id}`, { method: "DELETE" });
    if (focus?.kind === "milestone" && focus.id === id) setFocus(null);
    await query.reload();
  }

  async function placeTask(task: TaskDto, day: string): Promise<void> {
    setPlacingId(task.id);
    setError(null);
    try {
      await api(`/api/v1/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ deadline: deadlineOnDay(day, task.deadline) }),
      });
      setSelected(day);
      setFocus({ kind: "task", id: task.id });
      setPickerDay(null);
      await Promise.all([query.reload(), tasksQuery.reload()]);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPlacingId(null);
    }
  }

  const monthTaskRows = (events?.tasks ?? []).filter((task) => inMonth(task.deadline, cursor));
  const monthTasks = monthTaskRows.length;
  const monthDone = monthTaskRows.filter((task) => task.status === "DONE").length;
  const monthMeetings = (events?.meetings ?? []).filter((meeting) => inMonth(meeting.heldAt, cursor)).length;
  const openDeadlines = deadlines.length;
  const todayCount = (byDay.get(dayKey(new Date()))?.tasks.length ?? 0) + (byDay.get(dayKey(new Date()))?.meetings.length ?? 0) + (byDay.get(dayKey(new Date()))?.milestones.length ?? 0);
  const nextDeadline = deadlines[0];

  return (
    <div className="flex h-[calc(100dvh-2.5rem)] flex-col overflow-hidden">
      <PageHeader
        title="Calendar"
        action={
          <Button tone="accent" onClick={() => setMilestoneOpen(true)}>
            <Plus className="size-4" />
            Add milestone
          </Button>
        }
      />
      <CalendarBanner
        name={user?.name ?? ""}
        todayCount={todayCount}
        done={monthDone}
        total={monthTasks}
        meetings={monthMeetings}
        deadlines={openDeadlines}
        nextLabel={nextDeadline ? nextDeadline.when : "None open"}
      />
      {query.error ? <ErrorNote message={query.error} /> : null}
      {error && !milestoneOpen ? <div className="mb-3"><ErrorNote message={error} /></div> : null}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <section className="card flex min-h-0 flex-col overflow-hidden">
          <MonthNav
            cursor={cursor}
            onChange={(next) => {
              setCursor(next);
              setSelected(dayKey(next));
              setFocus(null);
            }}
          />
          <div className="grid shrink-0 grid-cols-7 gap-1 px-1.5 pt-1.5">
            {weekday.map((day) => (
              <div key={day} className="py-1 text-center text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                {day}
              </div>
            ))}
          </div>
          <div className="grid h-full min-h-0 flex-1 grid-cols-7 grid-rows-[repeat(6,minmax(0,1fr))] gap-1 bg-surface p-1.5">
            {slots.map((day, index) => {
              if (!day) return <div key={`empty-${index}`} className="rounded-lg bg-card/50" />;
              const key = dayKey(day);
              const items = byDay.get(key);
              const today = key === dayKey(new Date());
              const active = key === selected;
              const entries = dayEntries(items);
              return (
                <div key={key} className={cx("relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-lg bg-card shadow-[inset_0_0_0_1px_var(--border)]", active && "bg-muted shadow-[inset_0_0_0_1px_var(--accent)]")}>
                  <button
                    type="button"
                    onClick={() => { setSelected(key); setFocus(null); }}
                    className={cx("absolute left-1 top-1 z-20 grid size-6 place-items-center rounded-full text-xs font-semibold shadow-sm ring-1 ring-card", today ? "bg-accent text-accent-foreground" : "bg-card text-foreground")}
                  >
                    {day.getDate()}
                  </button>
                  {entries.length === 0 ? (
                    <button
                      type="button"
                      aria-label={`Add a task on ${key}`}
                      onClick={(event) => {
                        const cell = event.currentTarget.parentElement;
                        if (!cell) return;
                        const rect = cell.getBoundingClientRect();
                        setSelected(key);
                        setPickerDay(key);
                        setPickerAnchor({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
                      }}
                      className="flex min-h-0 flex-1 items-center justify-center text-muted-foreground hover:text-foreground"
                    >
                      <Plus className="size-4" />
                    </button>
                  ) : (
                    <>
                      <div className="flex h-full items-end justify-center px-1 pb-2 pt-8 md:hidden">
                        <EventDots
                          entries={entries}
                          onSelect={(entry) => { setSelected(key); setFocus({ kind: entry.kind, id: entry.id }); }}
                        />
                      </div>
                      <div className="hidden min-h-0 flex-1 px-2 pb-2 pt-8 md:block">
                        <EventDeck
                          entries={entries}
                          focus={focus}
                          onSelect={(entry) => { setSelected(key); setFocus({ kind: entry.kind, id: entry.id }); }}
                        />
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
        <aside className="card flex min-h-0 max-h-36 flex-col overflow-hidden p-3 lg:max-h-none">
          <h3 className="text-sm font-semibold tracking-tight text-foreground">Deadlines</h3>
          {deadlines.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No open deadlines.</p>
          ) : (
            <ul className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-hidden">
              {deadlines.map((task) => (
                <li key={task.id}>
                  <Link href={`/tasks?focus=${task.id}`} className="block rounded-lg bg-surface px-3 py-2 hover:bg-muted">
                    <span className="block truncate text-sm font-medium text-foreground">{task.title}</span>
                    <span className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className={task.overdue ? "text-destructive-foreground" : undefined}>{task.when}</span>
                      <Faces names={task.assignee ? [task.assignee] : []} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
      <DayDetail
        agenda={agenda}
        focus={focus}
        onRemove={(id) => void removeMilestone(id)}
      />
      {pickerDay && pickerAnchor ? (
        <DayTaskPopover anchor={pickerAnchor} title={`Add to ${formatDayHeading(pickerDay)}`} onClose={() => setPickerDay(null)}>
          <TaskPicker
            tasks={tasksQuery.data?.data ?? []}
            placingId={placingId}
            onPlace={(task) => void placeTask(task, pickerDay)}
          />
        </DayTaskPopover>
      ) : null}
      <Modal open={milestoneOpen} title="Add milestone" onClose={() => setMilestoneOpen(false)}>
        <form className="space-y-3" onSubmit={(event) => void addMilestone(event)}>
          {error ? <ErrorNote message={error} /> : null}
          <Field label="Title">
            <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field label="When">
            <input className="input" type="datetime-local" value={occursAt} onChange={(event) => setOccursAt(event.target.value)} />
          </Field>
          <Button type="submit">Add</Button>
        </form>
      </Modal>
    </div>
  );
}

function CalendarBanner({
  name,
  todayCount,
  done,
  total,
  meetings,
  deadlines,
  nextLabel,
}: {
  name: string;
  todayCount: number;
  done: number;
  total: number;
  meetings: number;
  deadlines: number;
  nextLabel: string;
}) {
  const now = new Date();
  const dateLabel = now.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" }).toUpperCase();
  const todayLine = todayCount === 0 ? "Nothing is scheduled today." : todayCount === 1 ? "You have one item today." : `You have ${todayCount} items today.`;
  return (
    <section className="brand-gradient mb-3 flex shrink-0 items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 sm:gap-5 sm:px-5 sm:py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px] uppercase tracking-[0.14em] text-white/70">{dateLabel}</p>
        <p className="truncate text-base font-semibold tracking-tight sm:text-lg">{greeting(now)}{name ? `, ${name}` : ""}.</p>
        <p className="truncate text-[11px] text-white/75 sm:text-xs">{todayLine}</p>
      </div>
      <div className="flex items-center gap-2">
        <ProgressRing value={done} total={total} />
        <div className="leading-none">
          <p className="text-sm font-semibold sm:text-base">{done}/{total}</p>
          <p className="mt-1 text-[9px] uppercase tracking-[0.12em] text-white/70">Done</p>
        </div>
      </div>
      <BannerStat value={String(meetings)} label="Meetings" hint="This month" />
      <BannerStat value={String(total)} label="Tasks" hint="This month" />
      <BannerStat value={String(deadlines)} label="Deadlines" hint={nextLabel} />
    </section>
  );
}

function BannerStat({ value, label, hint }: { value: string; label: string; hint: string }) {
  return (
    <div className="hidden min-w-0 border-l border-white/25 pl-4 sm:block">
      <p className="text-[10px] text-white/70">{label}</p>
      <p className="text-lg font-semibold leading-tight">{value}</p>
      <p className="truncate text-[10px] text-white/60">{hint}</p>
    </div>
  );
}

function ProgressRing({ value, total }: { value: number; total: number }) {
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const ratio = total === 0 ? 0 : Math.min(1, value / total);
  const filled = circumference * ratio;
  return (
    <svg viewBox="0 0 44 44" className="size-11 shrink-0" aria-hidden>
      <circle cx="22" cy="22" r={radius} fill="none" stroke="white" strokeOpacity="0.28" strokeWidth="4" />
      <circle
        cx="22"
        cy="22"
        r={radius}
        fill="none"
        stroke="white"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${filled} ${circumference - filled}`}
        transform="rotate(-90 22 22)"
      />
    </svg>
  );
}

function greeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

type CalendarEntry = {
  id: string;
  kind: "task" | "meeting" | "milestone";
  title: string;
  time: string;
  label: string;
  tone: "success" | "info" | "warning" | "muted";
  names: string[];
};

function dayEntries(items: DayBucket | undefined): CalendarEntry[] {
  if (!items) return [];
  const entries: Array<CalendarEntry & { at: number }> = [
    ...items.tasks.map((task) => ({
      id: task.id,
      kind: "task" as const,
      title: task.title,
      time: shortTime(task.deadline),
      label: TASK_STATUS_LABEL[task.status],
      tone: taskTone(task.status),
      names: task.assigneeName ? [task.assigneeName] : [],
      at: new Date(task.deadline).getTime(),
    })),
    ...items.meetings.map((meeting) => ({
      id: meeting.id,
      kind: "meeting" as const,
      title: meeting.title,
      time: shortTime(meeting.heldAt),
      label: "Meeting",
      tone: "info" as const,
      names: meeting.createdByName ? [meeting.createdByName] : [],
      at: new Date(meeting.heldAt).getTime(),
    })),
    ...items.milestones.map((milestone) => ({
      id: milestone.id,
      kind: "milestone" as const,
      title: milestone.title,
      time: shortTime(milestone.occursAt),
      label: "Milestone",
      tone: "warning" as const,
      names: [],
      at: new Date(milestone.occursAt).getTime(),
    })),
  ];
  return entries.sort((a, b) => a.at - b.at);
}

const toneDot = {
  success: "bg-success",
  info: "bg-info",
  warning: "bg-warning",
  muted: "bg-muted-foreground",
} as const;

function EventDots({
  entries,
  onSelect,
}: {
  entries: CalendarEntry[];
  onSelect: (entry: CalendarEntry) => void;
}) {
  const pile = entries.slice(0, 4);
  return (
    <span className="flex flex-col items-center">
      {pile.map((entry, index) => (
        <button
          key={`${entry.kind}-${entry.id}`}
          type="button"
          aria-label={entry.title}
          onClick={() => onSelect(entry)}
          className={cx("size-3.5 rounded-full ring-2 ring-card", index > 0 && "-mt-1.5", toneDot[entry.tone])}
          style={{ zIndex: pile.length - index }}
        />
      ))}
    </span>
  );
}

function EventDeck({
  entries,
  focus,
  onSelect,
}: {
  entries: CalendarEntry[];
  focus: Selection;
  onSelect: (entry: CalendarEntry) => void;
}) {
  const pile = entries.slice(0, 3);
  const peek = 7;
  const layerTone = ["success", "warning", "info"] as const;
  return (
    <div className="relative mx-auto w-full max-w-[11rem]" style={{ height: 56 + (pile.length - 1) * peek }}>
      {pile.slice(1).map((entry, index) => (
        <button
          key={`${entry.kind}-${entry.id}`}
          type="button"
          aria-label={entry.title}
          onClick={() => onSelect(entry)}
          className={cx("absolute h-14 rounded-lg shadow-sm", toneSurface[layerTone[index]])}
          style={{ top: (index + 1) * peek, left: (index + 1) * 6, right: (index + 1) * 6, zIndex: 4 - index }}
        />
      ))}
      <div className="absolute inset-x-0 top-0 z-10">
        <EventChip
          title={pile[0].title}
          time={pile[0].time}
          label={pile[0].label}
          tone={pile[0].tone}
          names={pile[0].names}
          selected={focus?.kind === pile[0].kind && focus.id === pile[0].id}
          onClick={() => onSelect(pile[0])}
        />
      </div>
    </div>
  );
}

const toneSurface = {
  success: "bg-success-muted",
  info: "bg-info-muted",
  warning: "bg-warning-muted",
  muted: "bg-secondary",
} as const;

function EventChip({
  title,
  time,
  label,
  tone,
  names,
  selected,
  onClick,
}: {
  title: string;
  time: string;
  label: string;
  tone: "success" | "info" | "warning" | "muted";
  names: string[];
  selected: boolean;
  onClick: () => void;
}) {
  const surface = toneSurface[tone];
  const dot = {
    success: "bg-success",
    info: "bg-info",
    warning: "bg-warning",
    muted: "bg-muted-foreground",
  }[tone];
  return (
    <button type="button" onClick={onClick} className={cx("flex h-14 w-full min-w-0 shrink-0 flex-col justify-center gap-1.5 overflow-hidden rounded-lg px-2.5 py-2 text-left shadow-sm", surface, selected && "ring-2 ring-accent")}>
      <span className="flex min-w-0 items-center gap-1">
        <span className="min-w-0 flex-1 truncate text-[11px] font-semibold leading-tight text-foreground">{title}</span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-card px-1.5 py-0.5 text-[9px] font-medium leading-none text-foreground">
          <span className={cx("size-1.5 rounded-full", dot)} />
          {label}
        </span>
      </span>
      <span className="flex min-w-0 items-center justify-between gap-1">
        <span className="truncate text-[10px] leading-none text-muted-foreground">{time}</span>
        <Faces names={names} />
      </span>
    </button>
  );
}

function Faces({ names }: { names: string[] }) {
  const shown = names.filter(Boolean).slice(0, 3);
  if (shown.length === 0) return null;
  return (
    <span className="flex shrink-0 -space-x-1.5">
      {shown.map((name) => (
        <span key={name} title={name} className="grid size-5 place-items-center rounded-full bg-accent text-[9px] font-semibold text-accent-foreground ring-2 ring-card">
          {initials(name)}
        </span>
      ))}
    </span>
  );
}

function DayDetail({
  agenda,
  focus,
  onRemove,
}: {
  agenda: DayBucket | undefined;
  focus: Selection;
  onRemove: (id: string) => void;
}) {
  const empty = !agenda || (agenda.tasks.length === 0 && agenda.meetings.length === 0 && agenda.milestones.length === 0);
  return (
    <section className="mt-2 h-28 shrink-0 overflow-hidden">
      {empty ? <p className="text-sm text-muted-foreground">Nothing on this day. Use the plus on the date to place a task.</p> : null}
      <div className="grid max-h-24 gap-2 overflow-hidden sm:grid-cols-2 lg:grid-cols-3">
        {agenda?.tasks.map((task) => (
          <article key={task.id} className={cx("card px-4 py-3", focus?.kind === "task" && focus.id === task.id && "bg-surface")}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Task</p>
                <Link href={`/tasks?focus=${task.id}`} className="mt-1 block text-sm font-medium text-foreground">{task.title}</Link>
                <p className="mt-1 text-xs text-muted-foreground">{formatWhen(task.deadline)} · {TASK_STATUS_LABEL[task.status]}</p>
              </div>
              <Faces names={task.assigneeName ? [task.assigneeName] : []} />
            </div>
          </article>
        ))}
        {agenda?.meetings.map((meeting) => (
          <article key={meeting.id} className={cx("card px-4 py-3", focus?.kind === "meeting" && focus.id === meeting.id && "bg-surface")}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Meeting</p>
                <Link href={`/meetings/${meeting.id}`} className="mt-1 block text-sm font-medium text-foreground">{meeting.title}</Link>
                <p className="mt-1 text-xs text-muted-foreground">{formatWhen(meeting.heldAt)}</p>
              </div>
              <Faces names={meeting.createdByName ? [meeting.createdByName] : []} />
            </div>
          </article>
        ))}
        {agenda?.milestones.map((milestone) => (
          <article key={milestone.id} className={cx("card px-4 py-3", focus?.kind === "milestone" && focus.id === milestone.id && "bg-surface")}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Milestone</p>
                <p className="mt-1 text-sm font-medium text-foreground">{milestone.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{formatWhen(milestone.occursAt)}</p>
              </div>
              <button type="button" className="text-xs text-muted-foreground hover:text-destructive-foreground" onClick={() => onRemove(milestone.id)}>Remove</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

type Anchor = { top: number; left: number; width: number; height: number };

function DayTaskPopover({
  anchor,
  title,
  onClose,
  children,
}: {
  anchor: Anchor;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: anchor.top + anchor.height + 8, left: anchor.left });

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const place = () => {
      const margin = 8;
      const rect = panel.getBoundingClientRect();
      let left = anchor.left;
      let top = anchor.top + anchor.height + margin;
      if (left + rect.width > window.innerWidth - margin) left = anchor.left + anchor.width - rect.width;
      if (left < margin) left = margin;
      if (top + rect.height > window.innerHeight - margin) top = anchor.top - rect.height - margin;
      if (top < margin) top = margin;
      setPosition((current) => (current.top === top && current.left === left ? current : { top, left }));
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [anchor]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onPointer = (event: MouseEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [onClose]);

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={title}
      className="fixed z-50 flex max-h-80 w-80 max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-lg border border-border bg-card shadow-xl"
      style={{ top: position.top, left: position.left }}
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <h2 className="truncate text-sm font-semibold tracking-tight text-foreground">{title}</h2>
        <button type="button" onClick={onClose} className="text-sm text-muted-foreground hover:text-foreground">
          Close
        </button>
      </div>
      <div className="overflow-y-auto px-3 py-1">{children}</div>
    </div>
  );
}

function TaskPicker({
  tasks,
  placingId,
  onPlace,
}: {
  tasks: TaskDto[];
  placingId: string | null;
  onPlace: (task: TaskDto) => void;
}) {
  const available = tasks.filter((task) => task.status !== "DONE" && !task.deadline);
  const ordered = [...available].sort((a, b) => a.title.localeCompare(b.title));
  if (ordered.length === 0) return <p className="text-sm text-muted-foreground">Every open task already has a date.</p>;
  return (
    <ul className="divide-y divide-border">
      {ordered.map((task) => (
        <li key={task.id} className="flex h-12 items-center gap-2">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">{task.title}</span>
            <span className="text-xs text-muted-foreground">{task.assignee?.name ?? "Unassigned"}</span>
          </span>
          <Faces names={task.assignee ? [task.assignee.name] : []} />
          <Button tone="accent" disabled={placingId === task.id} onClick={() => onPlace(task)}>
            {placingId === task.id ? "Adding…" : "Add"}
          </Button>
        </li>
      ))}
    </ul>
  );
}

function taskTone(status: TaskStatus): "success" | "info" | "warning" | "muted" {
  if (status === "IN_PROGRESS") return "success";
  if (status === "IN_REVIEW") return "warning";
  if (status === "DONE") return "muted";
  return "info";
}

function upcomingDeadlines(tasks: TaskDto[]): Array<{ id: string; title: string; when: string; overdue: boolean; assignee: string | null }> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return tasks
    .filter((task) => task.deadline && task.status !== "DONE")
    .sort((a, b) => new Date(a.deadline ?? 0).getTime() - new Date(b.deadline ?? 0).getTime())
    .slice(0, 8)
    .map((task) => {
      const when = new Date(task.deadline ?? 0);
      const day = new Date(when);
      day.setHours(0, 0, 0, 0);
      const diff = Math.round((day.getTime() - today.getTime()) / 86_400_000);
      const overdue = diff < 0;
      const label = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff > 1 ? `In ${diff} days` : `${Math.abs(diff)} days overdue`;
      return { id: task.id, title: task.title, when: label, overdue, assignee: task.assignee?.name ?? null };
    });
}

function deadlineOnDay(day: string, existing: string | null): string {
  const [year, month, date] = day.split("-").map(Number);
  const next = new Date(year, (month ?? 1) - 1, date ?? 1, 9, 0, 0, 0);
  if (existing) {
    const previous = new Date(existing);
    if (!Number.isNaN(previous.getTime())) next.setHours(previous.getHours(), previous.getMinutes(), 0, 0);
  }
  return next.toISOString();
}

function shortTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function formatDayHeading(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, date ?? 1).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

function inMonth(iso: string, cursor: Date): boolean {
  const date = new Date(iso);
  return date.getFullYear() === cursor.getFullYear() && date.getMonth() === cursor.getMonth();
}

function MonthNav({ cursor, onChange }: { cursor: Date; onChange: (next: Date) => void }) {
  const [panel, setPanel] = useState<"closed" | "months" | "years">("closed");
  const [browseYear, setBrowseYear] = useState(cursor.getFullYear());
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const yearPage = browseYear - (((browseYear % 12) + 12) % 12);

  function chooseMonth(nextMonth: number, nextYear = browseYear): void {
    const day = Math.min(cursor.getDate(), new Date(nextYear, nextMonth + 1, 0).getDate());
    onChange(new Date(nextYear, nextMonth, day));
    setPanel("closed");
  }

  return (
    <div className="relative flex items-center justify-between gap-2 border-b border-border px-3 py-2">
      <button type="button" aria-label="Previous month" onClick={() => onChange(new Date(year, month - 1, Math.min(cursor.getDate(), new Date(year, month, 0).getDate())))} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
        <ChevronLeft className="size-4" />
      </button>
      <button
        type="button"
        aria-expanded={panel !== "closed"}
        onClick={() => {
          setBrowseYear(year);
          setPanel((current) => (current === "closed" ? "months" : "closed"));
        }}
        className="rounded-md px-3 py-1.5 text-sm font-semibold tracking-tight text-foreground hover:bg-muted"
      >
        {monthNames[month]} {year}
      </button>
      <button type="button" aria-label="Next month" onClick={() => onChange(new Date(year, month + 1, Math.min(cursor.getDate(), new Date(year, month + 2, 0).getDate())))} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
        <ChevronRight className="size-4" />
      </button>
      {panel !== "closed" ? (
        <div className="absolute left-1/2 top-full z-20 mt-1 w-64 -translate-x-1/2 rounded-md border border-border bg-card p-2 shadow-xl">
          {panel === "months" ? (
            <>
              <div className="mb-1 flex items-center justify-between">
                <button type="button" aria-label="Previous year" onClick={() => setBrowseYear((value) => value - 1)} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                  <ChevronLeft className="size-4" />
                </button>
                <button type="button" onClick={() => setPanel("years")} className="rounded-md px-2 py-1 text-sm font-medium text-foreground hover:bg-muted">
                  {browseYear}
                </button>
                <button type="button" aria-label="Next year" onClick={() => setBrowseYear((value) => value + 1)} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {monthNames.map((name, index) => {
                  const current = index === month && browseYear === year;
                  return (
                    <button key={name} type="button" onClick={() => chooseMonth(index)} className={cx("rounded-md px-2 py-2 text-sm", current ? "bg-accent text-accent-foreground" : "text-foreground hover:bg-muted")}>
                      {name.slice(0, 3)}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="mb-1 flex items-center justify-between">
                <button type="button" aria-label="Previous years" onClick={() => setBrowseYear((value) => value - 12)} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-sm font-medium text-foreground">{yearPage} – {yearPage + 11}</span>
                <button type="button" aria-label="Next years" onClick={() => setBrowseYear((value) => value + 12)} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {Array.from({ length: 12 }, (_, index) => yearPage + index).map((value) => (
                  <button key={value} type="button" onClick={() => { setBrowseYear(value); setPanel("months"); }} className={cx("rounded-md px-2 py-2 text-sm", value === year ? "bg-accent text-accent-foreground" : "text-foreground hover:bg-muted")}>
                    {value}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function buildMonth(cursor: Date): Date[] {
  const count = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  return Array.from({ length: count }, (_, index) => new Date(cursor.getFullYear(), cursor.getMonth(), index + 1));
}

function monthGrid(cursor: Date): Array<Date | null> {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const cells: Array<Date | null> = Array.from({ length: 42 }, () => null);
  buildMonth(cursor).forEach((day, index) => {
    cells[offset + index] = day;
  });
  return cells;
}

function groupEvents(events: CalendarDto | undefined): Map<string, DayBucket> {
  const map = new Map<string, DayBucket>();
  const bucket = (iso: string) => {
    const key = dayKey(new Date(iso));
    const current = map.get(key) ?? { tasks: [], meetings: [], milestones: [] };
    map.set(key, current);
    return current;
  };
  for (const task of events?.tasks ?? []) bucket(task.deadline).tasks.push(task);
  for (const meeting of events?.meetings ?? []) bucket(meeting.heldAt).meetings.push(meeting);
  for (const milestone of events?.milestones ?? []) bucket(milestone.occursAt).milestones.push(milestone);
  return map;
}
