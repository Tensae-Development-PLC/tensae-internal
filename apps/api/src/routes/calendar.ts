import { milestoneSchema } from "@tensae/shared";
import { Router } from "express";
import { z } from "zod";
import { HttpError, asyncHandler, parse, requireUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { toMilestone } from "../serializers";

const rangeQuery = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
});

export const calendarRouter = Router();
calendarRouter.use(requireAuth);

calendarRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = parse(rangeQuery, req.query);
    const from = new Date(query.from);
    const to = new Date(query.to);
    if (from > to) throw new HttpError(400, "VALIDATION_ERROR", "`from` must be before `to`");

    const [tasks, meetings, milestones] = await Promise.all([
      prisma.task.findMany({
        where: { deadline: { gte: from, lte: to } },
        select: {
          id: true,
          title: true,
          deadline: true,
          status: true,
          priority: true,
          assignee: { select: { name: true } },
        },
        orderBy: { deadline: "asc" },
      }),
      prisma.meeting.findMany({
        where: { heldAt: { gte: from, lte: to } },
        select: { id: true, title: true, heldAt: true, createdBy: { select: { name: true } } },
        orderBy: { heldAt: "asc" },
      }),
      prisma.milestone.findMany({
        where: { occursAt: { gte: from, lte: to } },
        orderBy: { occursAt: "asc" },
      }),
    ]);

    res.json({
      data: {
        tasks: tasks.flatMap((task) =>
          task.deadline
            ? [
                {
                  id: task.id,
                  title: task.title,
                  deadline: task.deadline.toISOString(),
                  status: task.status,
                  priority: task.priority,
                  assigneeName: task.assignee?.name ?? null,
                },
              ]
            : [],
        ),
        meetings: meetings.map((meeting) => ({
          id: meeting.id,
          title: meeting.title,
          heldAt: meeting.heldAt.toISOString(),
          createdByName: meeting.createdBy.name,
        })),
        milestones: milestones.map(toMilestone),
      },
    });
  }),
);

export const milestoneRouter = Router();
milestoneRouter.use(requireAuth);

milestoneRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const rows = await prisma.milestone.findMany({ orderBy: { occursAt: "asc" } });
    res.json({ data: rows.map(toMilestone), total: rows.length });
  }),
);

milestoneRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    requireUser(req);
    const input = parse(milestoneSchema, req.body);
    const created = await prisma.milestone.create({
      data: {
        title: input.title,
        occursAt: new Date(input.occursAt),
        description: input.description,
      },
    });
    res.status(201).json({ data: toMilestone(created) });
  }),
);

milestoneRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const existing = await prisma.milestone.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new HttpError(404, "NOT_FOUND", "Milestone not found");
    await prisma.milestone.delete({ where: { id } });
    res.status(204).end();
  }),
);
