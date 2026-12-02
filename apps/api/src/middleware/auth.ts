import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { HttpError } from "../lib/http";
import { prisma } from "../lib/prisma";

type TokenPayload = {
  sub?: string;
};

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.get("authorization");
    const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
    if (!token) {
      throw new HttpError(401, "UNAUTHORIZED", "Authentication required");
    }
    const payload = jwt.verify(token, config.jwtSecret) as TokenPayload;
    if (!payload.sub) {
      throw new HttpError(401, "UNAUTHORIZED", "Invalid session");
    }
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, name: true, title: true },
    });
    if (!user) {
      throw new HttpError(401, "UNAUTHORIZED", "Session user no longer exists");
    }
    req.user = user;
    next();
  } catch (error) {
    if (error instanceof HttpError) {
      next(error);
      return;
    }
    next(new HttpError(401, "UNAUTHORIZED", "Invalid or expired session"));
  }
}
