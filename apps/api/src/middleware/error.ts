import { Prisma } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../lib/http";

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({
      error: { code: error.code, message: error.message, details: error.details },
    });
    return;
  }

  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P1000" || error.code === "P1001"))
  ) {
    res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Database is unavailable" } });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2025") {
      res.status(404).json({ error: { code: "NOT_FOUND", message: "Record not found" } });
      return;
    }
    if (error.code === "P2003") {
      res.status(400).json({ error: { code: "INVALID_REFERENCE", message: "Related record does not exist" } });
      return;
    }
    if (error.code === "P2002") {
      res.status(409).json({ error: { code: "CONFLICT", message: "A unique value already exists" } });
      return;
    }
  }

  if (error instanceof SyntaxError && "body" in error) {
    res.status(400).json({ error: { code: "INVALID_JSON", message: "Malformed JSON body" } });
    return;
  }

  console.error(error);
  res.status(500).json({ error: { code: "INTERNAL", message: "Unexpected server error" } });
}
