import { Prisma } from "@prisma/client";
import {
  syncStatusSchema,
  transactionEnrichSchema,
  transactionSyncSchema,
  transactionTypeSchema,
} from "@tensae/shared";
import { Router } from "express";
import { z } from "zod";
import { config } from "../config";
import { HttpError, asyncHandler, parse, requireUser } from "../lib/http";
import { prisma } from "../lib/prisma";
import { verifySha256Signature } from "../lib/signature";
import { requireAuth } from "../middleware/auth";
import { toDocument, toTransaction, transactionInclude } from "../serializers";
import { refreshSyncStatus } from "../services/transactions";

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  type: transactionTypeSchema.optional(),
  syncStatus: syncStatusSchema.optional(),
  q: z.string().trim().max(200).optional(),
});

export const transactionRouter = Router();

transactionRouter.post(
  "/sync",
  asyncHandler(async (req, res) => {
    const raw = req.rawBody;
    if (!raw) {
      throw new HttpError(400, "INVALID_JSON", "Expected a JSON body");
    }
    if (!verifySha256Signature(raw, req.get("x-tensae-signature"), config.webhookSecret)) {
      throw new HttpError(401, "UNAUTHORIZED", "Invalid webhook signature");
    }

    const input = parse(transactionSyncSchema, req.body);
    const existing = await prisma.transaction.findUnique({
      where: { externalId: input.externalId },
      include: transactionInclude,
    });
    if (existing) {
      res.status(200).json({ data: toTransaction(existing), duplicate: true });
      return;
    }

    const created = await prisma.transaction.create({
      data: {
        externalId: input.externalId,
        amount: input.amount,
        currency: input.currency,
        type: input.type,
        channel: input.channel,
        occurredAt: new Date(input.occurredAt),
        counterparty: input.counterparty,
        counterpartyAccount: input.counterpartyAccount,
        reference: input.reference,
        rawPayload: req.body as Prisma.InputJsonValue,
      },
      include: transactionInclude,
    });
    res.status(201).json({ data: toTransaction(created), duplicate: false });
  }),
);

transactionRouter.use(requireAuth);

transactionRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = parse(listQuery, req.query);
    const where: Prisma.TransactionWhereInput = {};
    if (query.type) where.type = query.type;
    if (query.syncStatus) where.syncStatus = query.syncStatus;
    if (query.q) {
      where.OR = [
        { counterparty: { contains: query.q, mode: "insensitive" } },
        { externalId: { contains: query.q, mode: "insensitive" } },
        { reference: { contains: query.q, mode: "insensitive" } },
        { category: { contains: query.q, mode: "insensitive" } },
      ];
    }
    const [total, rows] = await prisma.$transaction([
      prisma.transaction.count({ where }),
      prisma.transaction.findMany({
        where,
        include: transactionInclude,
        orderBy: { occurredAt: "desc" },
        take: query.limit,
        skip: query.offset,
      }),
    ]);
    res.json({ data: rows.map(toTransaction), total });
  }),
);

transactionRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const row = await prisma.transaction.findUnique({ where: { id }, include: transactionInclude });
    if (!row) throw new HttpError(404, "NOT_FOUND", "Transaction not found");
    const documents = await prisma.document.findMany({
      where: { transactionId: id },
      include: {
        uploader: { select: { id: true, email: true, name: true, title: true } },
        reviewer: { select: { id: true, email: true, name: true, title: true } },
        _count: { select: { comments: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ data: toTransaction(row), documents: documents.map(toDocument) });
  }),
);

transactionRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const user = requireUser(req);
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const input = parse(transactionEnrichSchema, req.body);
    const existing = await prisma.transaction.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new HttpError(404, "NOT_FOUND", "Transaction not found");

    await prisma.transaction.update({
      where: { id },
      data: {
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });
    await refreshSyncStatus(id, user.id);
    const row = await prisma.transaction.findUniqueOrThrow({ where: { id }, include: transactionInclude });
    res.json({ data: toTransaction(row) });
  }),
);
