import { Prisma } from "@prisma/client";
import { taskPatchSchema, taskPrioritySchema, taskStatusSchema, taskWriteSchema } from "@tensae/shared";
import { Router } from "express";
import { z } from "zod";
import { HttpError, asyncHandler, parse, requireUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { taskInclude, toTask } from "../serializers";
import { createTask, updateTask } from "../services/tasks";

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(100),
  offset: z.coerce.number().int().min(0).default(0),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  assigneeId: z.string().uuid().optional(),
  q: z.string().trim().max(200).optional(),
});

export const taskRouter = Router();
taskRouter.use(requireAuth);

taskRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = parse(listQuery, req.query);
    const where: Prisma.TaskWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.assigneeId) where.assigneeId = query.assigneeId;
    if (query.q) {
      where.OR = [
        { title: { contains: query.q, mode: "insensitive" } },
        { description: { contains: query.q, mode: "insensitive" } },
      ];
    }
    const [total, rows] = await prisma.$transaction([
      prisma.task.count({ where }),
      prisma.task.findMany({
        where,
        include: taskInclude,
        orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
        take: query.limit,
        skip: query.offset,
      }),
    ]);
    res.json({ data: rows.map(toTask), total });
  }),
);

taskRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const input = parse(taskWriteSchema, req.body);
    const task = await createTask(input, user.id);
    res.status(201).json({ data: task });
  }),
);

taskRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const row = await prisma.task.findUnique({ where: { id }, include: taskInclude });
    if (!row) throw new HttpError(404, "NOT_FOUND", "Task not found");
    res.json({ data: toTask(row) });
  }),
);

taskRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const input = parse(taskPatchSchema, req.body);
    const task = await updateTask(id, input);
    res.json({ data: task });
  }),
);

taskRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const existing = await prisma.task.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new HttpError(404, "NOT_FOUND", "Task not found");
    await prisma.task.delete({ where: { id } });
    res.status(204).end();
  }),
);
