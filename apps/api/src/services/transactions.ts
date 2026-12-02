import { prisma } from "../lib/prisma";

/** A transaction is enriched once a human adds a category, notes, or a supporting document. */
export async function refreshSyncStatus(transactionId: string, actorId: string | null): Promise<void> {
  const row = await prisma.transaction.findUnique({
    where: { id: transactionId },
    include: { _count: { select: { documents: true } } },
  });
  if (!row) return;

  const enriched = Boolean(row.category || row.notes || row._count.documents > 0);
  await prisma.transaction.update({
    where: { id: transactionId },
    data: enriched
      ? {
          syncStatus: "ENRICHED",
          enrichedAt: row.enrichedAt ?? new Date(),
          enrichedById: row.enrichedById ?? actorId,
        }
      : { syncStatus: "RECEIVED", enrichedAt: null, enrichedById: null },
  });
}
