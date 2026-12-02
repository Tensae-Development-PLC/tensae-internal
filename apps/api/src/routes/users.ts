import { Router } from "express";
import { asyncHandler } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { toUser } from "../serializers";

export const userRouter = Router();
userRouter.use(requireAuth);

userRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      select: { id: true, email: true, name: true, title: true },
      orderBy: { name: "asc" },
    });
    res.json({ data: users.map(toUser), total: users.length });
  }),
);
