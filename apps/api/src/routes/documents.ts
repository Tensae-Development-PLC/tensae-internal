import { randomUUID } from "node:crypto";
import path from "node:path";
import { documentKindSchema, documentPatchSchema, documentStatusSchema, documentWriteSchema, commentSchema } from "@tensae/shared";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { HttpError, asyncHandler, parse, requireUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { documentInclude, toComment, toDocument, toDocumentDetail } from "../serializers";
import { notifyDocumentReview, notifyDocumentStatus } from "../services/notifications";
import { assertAllowedMime, storage } from "../services/storage";
import { refreshSyncStatus } from "../services/transactions";
import type { NextFunction, Request, Response } from "express";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function withFile(req: Request, res: Response, next: NextFunction): void {
  upload.single("file")(req, res, (error: unknown) => {
    if (error) {
      const message = error instanceof Error ? error.message : "Upload failed";
      next(new HttpError(400, "UPLOAD_FAILED", message));
      return;
    }
    next();
  });
}

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  status: documentStatusSchema.optional(),
  kind: documentKindSchema.optional(),
  q: z.string().trim().max(200).optional(),
});

const commentInclude = {
  author: { select: { id: true, email: true, name: true, title: true } },
} as const;

export const documentRouter = Router();
documentRouter.use(requireAuth);

documentRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = parse(listQuery, req.query);
    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: "insensitive" as const } },
              { fileName: { contains: query.q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const [total, rows] = await prisma.$transaction([
      prisma.document.count({ where }),
      prisma.document.findMany({
        where,
        include: documentInclude,
        orderBy: { updatedAt: "desc" },
        take: query.limit,
        skip: query.offset,
      }),
    ]);
    res.json({ data: rows.map(toDocument), total });
  }),
);

documentRouter.post(
  "/",
  withFile,
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const file = req.file;
    if (!file) throw new HttpError(400, "VALIDATION_ERROR", "Attach a PDF or image");
    try {
      assertAllowedMime(file.mimetype);
    } catch {
      throw new HttpError(415, "UNSUPPORTED_MEDIA", "Upload a PDF, JPEG, PNG, WEBP, or GIF");
    }

    const body = req.body as Record<string, unknown>;
    const meta = parse(documentWriteSchema, {
      title: body.title,
      kind: body.kind,
      reviewerId: body.reviewerId ? body.reviewerId : null,
      transactionId: body.transactionId ? body.transactionId : null,
    });

    const extMatch = path.extname(file.originalname).toLowerCase().match(/^\.[a-z0-9]{1,8}$/);
    const key = `documents/${new Date().getUTCFullYear()}/${randomUUID()}${extMatch?.[0] ?? ""}`;
    await storage.put(key, file.buffer, file.mimetype);

    try {
      const created = await prisma.document.create({
        data: {
          title: meta.title,
          fileName: path.basename(file.originalname).slice(0, 240) || "upload",
          mimeType: file.mimetype,
          sizeBytes: file.size,
          storageKey: key,
          bucket: storage.bucket(),
          kind: meta.kind,
          uploaderId: user.id,
          reviewerId: meta.reviewerId ?? null,
          transactionId: meta.transactionId ?? null,
        },
        include: documentInclude,
      });
      if (created.transactionId) await refreshSyncStatus(created.transactionId, user.id);
      await notifyDocumentReview({
        documentId: created.id,
        title: created.title,
        reviewerId: created.reviewerId,
        actorId: user.id,
      });
      res.status(201).json({ data: toDocument(created) });
    } catch (error) {
      await storage.remove(key).catch(() => undefined);
      throw error;
    }
  }),
);

documentRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const row = await prisma.document.findUnique({ where: { id }, include: documentInclude });
    if (!row) throw new HttpError(404, "NOT_FOUND", "Document not found");
    const comments = await prisma.documentComment.findMany({
      where: { documentId: id },
      include: commentInclude,
      orderBy: { createdAt: "asc" },
    });
    res.json({ data: toDocumentDetail(row, comments) });
  }),
);

documentRouter.get(
  "/:id/content",
  asyncHandler(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const row = await prisma.document.findUnique({ where: { id } });
    if (!row) throw new HttpError(404, "NOT_FOUND", "Document not found");
    const stored = await storage.get(row.storageKey, row.mimeType);
    const filename = row.fileName.replace(/[\r\n"]/g, "");
    res.setHeader("Content-Type", stored.mimeType);
    if (stored.size > 0) res.setHeader("Content-Length", String(stored.size));
    res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
    stored.stream.on("error", (error) => {
      console.error(error);
      if (!res.headersSent) {
        res.status(500).json({ error: { code: "STORAGE", message: "Could not read the file" } });
      } else {
        res.destroy();
      }
    });
    stored.stream.pipe(res);
  }),
);

documentRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const input = parse(documentPatchSchema, req.body);
    const existing = await prisma.document.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, "NOT_FOUND", "Document not found");

    const updated = await prisma.document.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.kind !== undefined ? { kind: input.kind } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.reviewerId !== undefined ? { reviewerId: input.reviewerId } : {}),
      },
      include: documentInclude,
    });

    if (input.reviewerId && input.reviewerId !== existing.reviewerId) {
      await notifyDocumentReview({
        documentId: updated.id,
        title: updated.title,
        reviewerId: updated.reviewerId,
        actorId: user.id,
      });
    }
    if (input.status && input.status !== existing.status) {
      await notifyDocumentStatus({
        documentId: updated.id,
        title: updated.title,
        status: updated.status,
        uploaderId: updated.uploaderId,
        actorId: user.id,
      });
    }
    res.json({ data: toDocument(updated) });
  }),
);

documentRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const existing = await prisma.document.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, "NOT_FOUND", "Document not found");
    await prisma.document.delete({ where: { id } });
    await storage.remove(existing.storageKey).catch(() => undefined);
    if (existing.transactionId) await refreshSyncStatus(existing.transactionId, user.id);
    res.status(204).end();
  }),
);

documentRouter.post(
  "/:id/comments",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const input = parse(commentSchema, req.body);
    const document = await prisma.document.findUnique({
      where: { id },
      select: { id: true, title: true, reviewerId: true, uploaderId: true },
    });
    if (!document) throw new HttpError(404, "NOT_FOUND", "Document not found");

    const comment = await prisma.documentComment.create({
      data: { documentId: id, authorId: user.id, body: input.body },
      include: commentInclude,
    });

    const recipients = new Set<string>();
    if (document.reviewerId) recipients.add(document.reviewerId);
    recipients.add(document.uploaderId);
    recipients.delete(user.id);
    await Promise.all(
      [...recipients].map((userId) =>
        prisma.notification.create({
          data: {
            userId,
            type: "DOCUMENT_REVIEW",
            title: "New document comment",
            body: `${user.name} commented on ${document.title}.`,
            entityType: "document",
            entityId: document.id,
          },
        }),
      ),
    );

    res.status(201).json({ data: toComment(comment) });
  }),
);
