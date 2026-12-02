import cors from "cors";
import type { Request } from "express";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { config } from "./config";
import { prisma } from "./lib/prisma";
import { errorHandler } from "./middleware/error";
import { authRouter } from "./routes/auth";
import { calendarRouter, milestoneRouter } from "./routes/calendar";
import { dashboardRouter } from "./routes/dashboard";
import { documentRouter } from "./routes/documents";
import { meetingRouter } from "./routes/meetings";
import { notificationRouter } from "./routes/notifications";
import { taskRouter } from "./routes/tasks";
import { transactionRouter } from "./routes/transactions";
import { userRouter } from "./routes/users";

export function createApp(): express.Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin: config.frontendOrigin,
      allowedHeaders: ["Content-Type", "Authorization", "X-Tensae-Signature", "X-Cron-Secret"],
    }),
  );
  app.use(morgan(config.nodeEnv === "production" ? "combined" : "dev"));
  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buffer) => {
        (req as Request).rawBody = Buffer.from(buffer);
      },
    }),
  );

  app.get("/health", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ ok: true, db: "up" });
    } catch {
      res.status(503).json({ ok: false, db: "down" });
    }
  });

  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/transactions", transactionRouter);
  app.use("/api/v1/tasks", taskRouter);
  app.use("/api/v1/documents", documentRouter);
  app.use("/api/v1/meetings", meetingRouter);
  app.use("/api/v1/calendar", calendarRouter);
  app.use("/api/v1/milestones", milestoneRouter);
  app.use("/api/v1/notifications", notificationRouter);
  app.use("/api/v1/dashboard", dashboardRouter);
  app.use("/api/v1/users", userRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } });
  });
  app.use(errorHandler);
  return app;
}
