import { Router } from "express";
import { z } from "zod";
import { config } from "../config";
import { HttpError, asyncHandler, parse, requireUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { signedEqual } from "../lib/signature";
import { requireAuth } from "../middleware/auth";
import { toNotification } from "../serializers";
import { dispatchDeadlineReminders } from "../services/notifications";

export const notificationRouter = Router();

notificationRouter.post(
  "/dispatch-reminders",
  asyncHandler(async (req, res) => {
    if (!config.cronSecret) {
      throw new HttpError(503, "NOT_CONFIGURED", "Set CRON_SECRET before dispatching reminders");
    }
    const provided = req.get("x-cron-secret") ?? "";
    if (!signedEqual(provided, config.cronSecret)) {
      throw new HttpError(401, "UNAUTHORIZED", "Invalid cron secret");
    }
    const result = await dispatchDeadlineReminders();
    res.json({ data: result });
  }),
);

notificationRouter.use(requireAuth);

notificationRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const query = parse(
      z.object({
        limit: z.coerce.number().int().min(1).max(100).default(30),
        unread: z.enum(["true", "false"]).optional(),
      }),
      req.query,
    );
    const where = {
      userId: user.id,
      ...(query.unread === "true" ? { readAt: null } : {}),
    };
    const [total, rows] = await prisma.$transaction([
      prisma.notification.count({ where }),
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: query.limit,
      }),
    ]);
    res.json({ data: rows.map(toNotification), total });
  }),
);

notificationRouter.get(
  "/unread-count",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const count = await prisma.notification.count({ where: { userId: user.id, readAt: null } });
    res.json({ data: { count } });
  }),
);

notificationRouter.post(
  "/read-all",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    await prisma.notification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    res.status(204).end();
  }),
);

notificationRouter.post(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const existing = await prisma.notification.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new HttpError(404, "NOT_FOUND", "Notification not found");
    const updated = await prisma.notification.update({
      where: { id },
      data: { readAt: existing.readAt ?? new Date() },
    });
    res.json({ data: toNotification(updated) });
  }),
);
