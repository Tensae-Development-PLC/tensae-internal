import type { NotificationType } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { sendMail } from "./mailer";

const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;
const REMINDER_DEDUPE_MS = 20 * 60 * 60 * 1000;

export async function createNotification(input: {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  entityType?: string;
  entityId?: string;
}): Promise<void> {
  await prisma.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
    },
  });
}

export async function notifyTaskAssigned(task: {
  id: string;
  title: string;
  deadline: Date | null;
  assignee: { id: string; email: string; name: string } | null;
}): Promise<void> {
  if (!task.assignee) return;
  const when = task.deadline ? task.deadline.toISOString() : "no deadline";
  const body = `${task.title} is assigned to you. Deadline: ${when}.`;
  await createNotification({
    userId: task.assignee.id,
    type: "TASK_ASSIGNED",
    title: "Task assigned",
    body,
    entityType: "task",
    entityId: task.id,
  });
  await sendMail(task.assignee.email, `Task assigned: ${task.title}`, body);
}

export async function remindIfDueSoon(task: {
  id: string;
  title: string;
  status: string;
  deadline: Date | null;
  assigneeId: string | null;
}): Promise<void> {
  if (!task.assigneeId || !task.deadline || task.status === "DONE") return;
  const now = Date.now();
  const due = task.deadline.getTime();
  if (due < now || due > now + REMINDER_WINDOW_MS) return;

  const recent = await prisma.notification.findFirst({
    where: {
      userId: task.assigneeId,
      type: "DEADLINE_REMINDER",
      entityId: task.id,
      createdAt: { gte: new Date(now - REMINDER_DEDUPE_MS) },
    },
  });
  if (recent) return;

  const assignee = await prisma.user.findUnique({
    where: { id: task.assigneeId },
    select: { email: true, name: true },
  });
  if (!assignee) return;

  const body = `${task.title} is due ${task.deadline.toISOString()}.`;
  await createNotification({
    userId: task.assigneeId,
    type: "DEADLINE_REMINDER",
    title: "Deadline approaching",
    body,
    entityType: "task",
    entityId: task.id,
  });
  await sendMail(assignee.email, `Deadline approaching: ${task.title}`, body);
}

export async function dispatchDeadlineReminders(): Promise<{ sent: number }> {
  const now = new Date();
  const horizon = new Date(now.getTime() + REMINDER_WINDOW_MS);
  const tasks = await prisma.task.findMany({
    where: {
      status: { not: "DONE" },
      deadline: { gte: now, lte: horizon },
      assigneeId: { not: null },
    },
    select: { id: true, title: true, status: true, deadline: true, assigneeId: true },
  });

  let sent = 0;
  for (const task of tasks) {
    const before = await prisma.notification.count({
      where: { type: "DEADLINE_REMINDER", entityId: task.id, createdAt: { gte: new Date(now.getTime() - REMINDER_DEDUPE_MS) } },
    });
    await remindIfDueSoon(task);
    const after = await prisma.notification.count({
      where: { type: "DEADLINE_REMINDER", entityId: task.id, createdAt: { gte: new Date(now.getTime() - REMINDER_DEDUPE_MS) } },
    });
    if (after > before) sent += 1;
  }
  return { sent };
}

export async function notifyDocumentReview(input: {
  documentId: string;
  title: string;
  reviewerId: string | null;
  actorId: string;
}): Promise<void> {
  if (!input.reviewerId || input.reviewerId === input.actorId) return;
  await createNotification({
    userId: input.reviewerId,
    type: "DOCUMENT_REVIEW",
    title: "Document ready for review",
    body: `${input.title} is waiting for your review.`,
    entityType: "document",
    entityId: input.documentId,
  });
}

export async function notifyDocumentStatus(input: {
  documentId: string;
  title: string;
  status: string;
  uploaderId: string;
  actorId: string;
}): Promise<void> {
  if (input.uploaderId === input.actorId) return;
  await createNotification({
    userId: input.uploaderId,
    type: "DOCUMENT_STATUS",
    title: "Document review updated",
    body: `${input.title} is now ${input.status.replaceAll("_", " ").toLowerCase()}.`,
    entityType: "document",
    entityId: input.documentId,
  });
}

export async function notifyMeetingTask(input: {
  userId: string;
  taskId: string;
  meetingTitle: string;
  taskTitle: string;
}): Promise<void> {
  await createNotification({
    userId: input.userId,
    type: "MEETING_ACTION",
    title: "Action item created",
    body: `"${input.taskTitle}" was created from ${input.meetingTitle}.`,
    entityType: "task",
    entityId: input.taskId,
  });
}
