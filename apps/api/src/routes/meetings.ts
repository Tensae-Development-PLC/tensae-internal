import { taskWriteSchema } from "@tensae/shared";
import { meetingPatchSchema, meetingWriteSchema } from "@tensae/shared";
import { Router } from "express";
import { z } from "zod";
import { HttpError, asyncHandler, parse, requireUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { meetingInclude, toMeeting } from "../serializers";
import { notifyMeetingTask } from "../services/notifications";
import { createTask } from "../services/tasks";

export const meetingRouter = Router();
meetingRouter.use(requireAuth);

async function loadMeeting(id: string) {
  return prisma.meeting.findUnique({ where: { id }, include: meetingInclude });
}

meetingRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const rows = await prisma.meeting.findMany({
      include: meetingInclude,
      orderBy: { heldAt: "desc" },
    });
    res.json({ data: rows.map(toMeeting), total: rows.length });
  }),
);

meetingRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const input = parse(meetingWriteSchema, req.body);
    const created = await prisma.meeting.create({
      data: {
        title: input.title,
        heldAt: new Date(input.heldAt),
        summary: input.summary,
        createdById: user.id,
        points: {
          create: input.points.map((point, position) => ({ body: point.body, position })),
        },
      },
      include: meetingInclude,
    });
    res.status(201).json({ data: toMeeting(created) });
  }),
);

meetingRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const row = await loadMeeting(id);
    if (!row) throw new HttpError(404, "NOT_FOUND", "Meeting not found");
    res.json({ data: toMeeting(row) });
  }),
);

meetingRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const input = parse(meetingPatchSchema, req.body);
    const existing = await prisma.meeting.findUnique({
      where: { id },
      include: { points: { include: { task: { select: { id: true } } } } },
    });
    if (!existing) throw new HttpError(404, "NOT_FOUND", "Meeting not found");

    if (input.points) {
      const incomingIds = new Set(input.points.flatMap((point) => (point.id ? [point.id] : [])));
      const removing = existing.points.filter((point) => !incomingIds.has(point.id));
      if (removing.some((point) => point.task)) {
        throw new HttpError(
          409,
          "POINT_HAS_TASK",
          "Delete the generated task before removing its discussion point",
        );
      }
      const known = new Set(existing.points.map((point) => point.id));
      for (const point of input.points) {
        if (point.id && !known.has(point.id)) {
          throw new HttpError(400, "INVALID_REFERENCE", "Discussion point does not belong to this meeting");
        }
      }

      await prisma.$transaction(async (tx) => {
        if (removing.length) {
          await tx.meetingPoint.deleteMany({ where: { id: { in: removing.map((point) => point.id) } } });
        }
        for (const [position, point] of input.points!.entries()) {
          if (point.id) {
            await tx.meetingPoint.update({
              where: { id: point.id },
              data: { body: point.body, position },
            });
          } else {
            await tx.meetingPoint.create({
              data: { meetingId: id, body: point.body, position },
            });
          }
        }
      });
    }

    const updated = await prisma.meeting.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.heldAt !== undefined ? { heldAt: new Date(input.heldAt) } : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
      },
      include: meetingInclude,
    });
    res.json({ data: toMeeting(updated) });
  }),
);

meetingRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const existing = await prisma.meeting.findUnique({
      where: { id },
      include: { points: { include: { task: { select: { id: true } } } } },
    });
    if (!existing) throw new HttpError(404, "NOT_FOUND", "Meeting not found");
    if (existing.points.some((point) => point.task)) {
      throw new HttpError(409, "POINT_HAS_TASK", "Delete generated tasks before deleting this meeting");
    }
    await prisma.meeting.delete({ where: { id } });
    res.status(204).end();
  }),
);

meetingRouter.post(
  "/:meetingId/points/:pointId/tasks",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const params = parse(
      z.object({ meetingId: z.string().uuid(), pointId: z.string().uuid() }),
      req.params,
    );
    const input = parse(taskWriteSchema, req.body);
    const point = await prisma.meetingPoint.findFirst({
      where: { id: params.pointId, meetingId: params.meetingId },
      include: { task: { select: { id: true } }, meeting: { select: { title: true } } },
    });
    if (!point) throw new HttpError(404, "NOT_FOUND", "Discussion point not found");
    if (point.task) {
      throw new HttpError(409, "TASK_EXISTS", "This discussion point already has a task");
    }

    const task = await createTask(input, user.id, point.id);
    if (task.assignee && task.assignee.id !== user.id) {
      await notifyMeetingTask({
        userId: user.id,
        taskId: task.id,
        meetingTitle: point.meeting.title,
        taskTitle: task.title,
      });
    }
    res.status(201).json({ data: task });
  }),
);
