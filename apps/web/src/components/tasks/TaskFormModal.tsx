"use client";

import type { DocumentDto, ListDto, TaskDto, TaskPriority, TaskStatus, TransactionDto, UserDto } from "@tensae/shared";
import { TASK_PRIORITIES, TASK_STATUSES, taskWriteSchema } from "@tensae/shared";
import { ChevronDown } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Money } from "@/components/Money";
import { LocationField, emptyLocation, locationPayload, type LocationDraft } from "@/components/tasks/LocationField";
import { Button, ErrorNote, Field, Modal, Select, TextArea } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { fromLocalInput, toLocalInput } from "@/lib/format";
import { PRIORITY_LABEL, TASK_STATUS_LABEL } from "@/lib/labels";

export function TaskFormModal({
  open,
  onClose,
  onSaved,
  task,
  meetingPoint,
  presetTitle,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  task?: TaskDto | null;
  meetingPoint?: { meetingId: string; pointId: string } | null;
  presetTitle?: string;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>("TODO");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [deadline, setDeadline] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [location, setLocation] = useState<LocationDraft>(emptyLocation);
  const [documentIds, setDocumentIds] = useState<string[]>([]);
  const [transactionIds, setTransactionIds] = useState<string[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [documents, setDocuments] = useState<DocumentDto[]>([]);
  const [transactions, setTransactions] = useState<TransactionDto[]>([]);
  const [linksReady, setLinksReady] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(task?.title ?? presetTitle ?? "");
    setDescription(task?.description ?? (presetTitle ? presetTitle : ""));
    setStatus(task?.status ?? "TODO");
    setPriority(task?.priority ?? "MEDIUM");
    setDeadline(toLocalInput(task?.deadline));
    setAssigneeId(task?.assignee?.id ?? "");
    setDocumentIds(task?.documents.map((item) => item.id) ?? []);
    setTransactionIds(task?.transactions.map((item) => item.id) ?? []);
    if (task?.mapsUrl) {
      setLocation({ mode: "link", lat: "", lng: "", label: task.locationLabel ?? "", mapsUrl: task.mapsUrl });
    } else if (task?.locationLat && task.locationLng) {
      setLocation({ mode: "coordinates", lat: task.locationLat, lng: task.locationLng, label: task.locationLabel ?? "", mapsUrl: "" });
    } else {
      setLocation(emptyLocation);
    }
    const hasLocation = Boolean(task?.mapsUrl || (task?.locationLat && task?.locationLng));
    const hasLinks = (task?.documents.length ?? 0) > 0 || (task?.transactions.length ?? 0) > 0;
    setExtrasOpen(hasLocation || hasLinks);
    setError(null);
    setLinksReady(false);
    void Promise.all([
      api<ListDto<UserDto>>("/api/v1/users"),
      api<ListDto<DocumentDto>>("/api/v1/documents?limit=100"),
      api<ListDto<TransactionDto>>("/api/v1/transactions?limit=100"),
    ])
      .then(([userList, documentList, transactionList]) => {
        setUsers(userList.data);
        setDocuments(documentList.data);
        setTransactions(transactionList.data);
        setLinksReady(true);
      })
      .catch((caught: unknown) => setError(errorMessage(caught)));
  }, [open, task, presetTitle]);

  function toggle(list: string[], id: string, setList: (next: string[]) => void): void {
    setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  async function submit(): Promise<void> {
    if (location.mode === "coordinates" && (location.lat.trim() === "" || location.lng.trim() === "")) {
      setError("Enter both latitude and longitude, or drop a pin");
      return;
    }
    const parsed = taskWriteSchema.safeParse({
      title,
      description,
      status,
      priority,
      deadline: fromLocalInput(deadline),
      assigneeId: assigneeId || null,
      ...locationPayload(location),
      ...(linksReady ? { documentIds, transactionIds } : {}),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the task fields");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const path = meetingPoint
        ? `/api/v1/meetings/${meetingPoint.meetingId}/points/${meetingPoint.pointId}/tasks`
        : task
          ? `/api/v1/tasks/${task.id}`
          : "/api/v1/tasks";
      await api(path, {
        method: task ? "PATCH" : "POST",
        body: JSON.stringify(parsed.data),
      });
      onSaved();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  async function remove(): Promise<void> {
    if (!task) return;
    setSaving(true);
    try {
      await api(`/api/v1/tasks/${task.id}`, { method: "DELETE" });
      onSaved();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={task ? "Edit task" : meetingPoint ? "Convert to task" : "Add task"}>
      <div className="space-y-4">
        {error ? <ErrorNote message={error} /> : null}
        <Field label="Title">
          <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Description">
          <TextArea value={description} onChange={(event) => setDescription(event.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Status">
            <Select value={status} onChange={(event) => setStatus(event.target.value as TaskStatus)}>
              {TASK_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {TASK_STATUS_LABEL[item]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)}>
              {TASK_PRIORITIES.map((item) => (
                <option key={item} value={item}>
                  {PRIORITY_LABEL[item]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Deadline">
            <input className="input" type="datetime-local" value={deadline} onChange={(event) => setDeadline(event.target.value)} />
          </Field>
        </div>
        <Field label="Assignee">
          <Select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
            <option value="">Unassigned</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name} · {user.title}
              </option>
            ))}
          </Select>
        </Field>
        <div className="overflow-hidden rounded-xl bg-surface">
          <button
            type="button"
            aria-expanded={extrasOpen}
            onClick={() => setExtrasOpen((value) => !value)}
            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm font-medium text-foreground hover:bg-muted"
          >
            Additional options
            <ChevronDown size={16} className={extrasOpen ? "rotate-180 text-muted-foreground transition" : "text-muted-foreground transition"} />
          </button>
          {extrasOpen ? (
            <div className="space-y-4 border-t border-border px-3 py-3">
              <p className="text-xs text-muted-foreground">Location, documents, and transactions are optional.</p>
              <LocationField value={location} onChange={setLocation} />
              <div className="grid gap-3 sm:grid-cols-2">
                <CheckboxList
                  label="Linked documents"
                  empty="No documents uploaded yet."
                  options={documents.map((item) => ({ id: item.id, label: item.title }))}
                  selected={documentIds}
                  onToggle={(id) => toggle(documentIds, id, setDocumentIds)}
                />
                <CheckboxList
                  label="Linked transactions"
                  empty="No synced transactions yet."
                  options={transactions.map((item) => ({
                    id: item.id,
                    label: (
                      <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
                        <span>{item.counterparty}</span>
                        <Money amount={item.amount} currency={item.currency} className="text-xs" />
                      </span>
                    ),
                  }))}
                  selected={transactionIds}
                  onToggle={(id) => toggle(transactionIds, id, setTransactionIds)}
                />
              </div>
            </div>
          ) : null}
        </div>
        <div className="flex items-center justify-between gap-3 pt-2">
          {task ? (
            <Button tone="danger" onClick={() => void remove()} disabled={saving}>
              Delete
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={() => void submit()} disabled={saving}>
            {saving ? "Saving…" : task ? "Save task" : "Add"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function CheckboxList({
  label,
  empty,
  options,
  selected,
  onToggle,
}: {
  label: string;
  empty: string;
  options: { id: string; label: ReactNode }[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div>
      <p className="label">{label}</p>
      <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg bg-card p-2">
        {options.length === 0 ? <p className="px-1 py-2 text-xs text-muted-foreground">{empty}</p> : null}
        {options.map((option) => (
          <label key={option.id} className="flex items-start gap-2 rounded px-1 py-1 text-sm text-muted-foreground hover:bg-muted">
            <input type="checkbox" checked={selected.includes(option.id)} onChange={() => onToggle(option.id)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
