import { Prisma } from "@prisma/client";
import type { TaskPatchInput, TaskWriteInput } from "@tensae/shared";
import { HttpError } from "../lib/http";
import { prisma } from "../lib/prisma";
import { taskInclude, toTask } from "../serializers";
import type { TaskDto } from "@tensae/shared";
import { notifyTaskAssigned, remindIfDueSoon } from "./notifications";

async function assertLinks(documentIds?: string[], transactionIds?: string[]): Promise<void> {
  if (documentIds) {
    const unique = new Set(documentIds);
    const count = await prisma.document.count({ where: { id: { in: [...unique] } } });
    if (count !== unique.size) {
      throw new HttpError(400, "INVALID_REFERENCE", "One or more documents do not exist");
    }
  }
  if (transactionIds) {
    const unique = new Set(transactionIds);
    const count = await prisma.transaction.count({ where: { id: { in: [...unique] } } });
    if (count !== unique.size) {
      throw new HttpError(400, "INVALID_REFERENCE", "One or more transactions do not exist");
    }
  }
}

function decimalOrNull(value: number | null | undefined): Prisma.Decimal | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Prisma.Decimal(value.toFixed(6));
}

function dateOrNull(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Date(value);
}

export async function createTask(
  input: TaskWriteInput,
  createdById: string,
  meetingPointId?: string,
): Promise<TaskDto> {
  await assertLinks(input.documentIds, input.transactionIds);
  const task = await prisma.task.create({
    data: {
      title: input.title,
      description: input.description,
      status: input.status,
      priority: input.priority,
      deadline: dateOrNull(input.deadline) ?? null,
      locationLat: decimalOrNull(input.locationLat) ?? null,
      locationLng: decimalOrNull(input.locationLng) ?? null,
      locationLabel: input.locationLabel ?? null,
      mapsUrl: input.mapsUrl ?? null,
      createdBy: { connect: { id: createdById } },
      ...(input.assigneeId ? { assignee: { connect: { id: input.assigneeId } } } : {}),
      ...(meetingPointId ? { meetingPoint: { connect: { id: meetingPointId } } } : {}),
      ...(input.documentIds?.length
        ? { documents: { create: input.documentIds.map((documentId) => ({ documentId })) } }
        : {}),
      ...(input.transactionIds?.length
        ? { transactions: { create: input.transactionIds.map((transactionId) => ({ transactionId })) } }
        : {}),
    },
    include: taskInclude,
  });

  if (task.assignee) {
    await notifyTaskAssigned({
      id: task.id,
      title: task.title,
      deadline: task.deadline,
      assignee: task.assignee,
    });
  }
  await remindIfDueSoon(task);
  return toTask(task);
}

export async function updateTask(id: string, input: TaskPatchInput): Promise<TaskDto> {
  const existing = await prisma.task.findUnique({ where: { id }, select: { id: true, assigneeId: true } });
  if (!existing) {
    throw new HttpError(404, "NOT_FOUND", "Task not found");
  }
  await assertLinks(input.documentIds, input.transactionIds);

  const data: Prisma.TaskUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description;
  if (input.status !== undefined) data.status = input.status;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.deadline !== undefined) data.deadline = dateOrNull(input.deadline);
  if (input.locationLat !== undefined) data.locationLat = decimalOrNull(input.locationLat);
  if (input.locationLng !== undefined) data.locationLng = decimalOrNull(input.locationLng);
  if (input.locationLabel !== undefined) data.locationLabel = input.locationLabel;
  if (input.mapsUrl !== undefined) data.mapsUrl = input.mapsUrl;
  if (input.assigneeId !== undefined) {
    if (input.assigneeId) data.assignee = { connect: { id: input.assigneeId } };
    else if (existing.assigneeId) data.assignee = { disconnect: true };
  }

  const task = await prisma.$transaction(async (tx) => {
    if (input.documentIds) {
      await tx.taskDocument.deleteMany({ where: { taskId: id } });
      if (input.documentIds.length) {
        await tx.taskDocument.createMany({
          data: input.documentIds.map((documentId) => ({ taskId: id, documentId })),
        });
      }
    }
    if (input.transactionIds) {
      await tx.taskTransaction.deleteMany({ where: { taskId: id } });
      if (input.transactionIds.length) {
        await tx.taskTransaction.createMany({
          data: input.transactionIds.map((transactionId) => ({ taskId: id, transactionId })),
        });
      }
    }
    return tx.task.update({ where: { id }, data, include: taskInclude });
  });

  if (task.assignee && task.assignee.id !== existing.assigneeId) {
    await notifyTaskAssigned({
      id: task.id,
      title: task.title,
      deadline: task.deadline,
      assignee: task.assignee,
    });
  }
  await remindIfDueSoon(task);
  return toTask(task);
}
