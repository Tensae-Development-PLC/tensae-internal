import { loginSchema, type LoginResultDto, type UserDto } from "@tensae/shared";
import bcrypt from "bcryptjs";
import { Router } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { asyncHandler, parse, requireUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { toUser } from "../serializers";

export const authRouter = Router();

authRouter.post(
  "/login",
  asyncHandler(async (req, res) => {
    const input = parse(loginSchema, req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    const valid = user ? await bcrypt.compare(input.password, user.passwordHash) : false;
    if (!user || !valid) {
      res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Email or password is incorrect" } });
      return;
    }
    const token = jwt.sign({ sub: user.id }, config.jwtSecret, { expiresIn: "12h" });
    const body: { data: LoginResultDto } = { data: { token, user: toUser(user) } };
    res.json(body);
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const body: { data: UserDto } = { data: user };
    res.json(body);
  }),
);
