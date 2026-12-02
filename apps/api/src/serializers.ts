import type { Prisma } from "@prisma/client";
import type {
  DocumentCommentDto,
  DocumentDetailDto,
  DocumentDto,
  MeetingDto,
  MilestoneDto,
  NotificationDto,
  TaskDto,
  TransactionDto,
  UserDto,
} from "@tensae/shared";

const userSelect = { id: true, email: true, name: true, title: true } as const;

export const transactionInclude = {
  enrichedBy: { select: userSelect },
  _count: { select: { documents: true } },
} satisfies Prisma.TransactionInclude;

export const documentInclude = {
  uploader: { select: userSelect },
  reviewer: { select: userSelect },
  _count: { select: { comments: true } },
} satisfies Prisma.DocumentInclude;

export const taskInclude = {
  assignee: { select: userSelect },
  createdBy: { select: userSelect },
  meetingPoint: {
    select: {
      id: true,
      meeting: { select: { id: true, title: true } },
    },
  },
  documents: {
    include: { document: { select: { id: true, title: true, kind: true } } },
  },
  transactions: {
    include: {
      transaction: {
        select: { id: true, externalId: true, amount: true, currency: true, type: true, counterparty: true },
      },
    },
  },
} satisfies Prisma.TaskInclude;

export const meetingInclude = {
  createdBy: { select: userSelect },
  points: {
    orderBy: { position: "asc" as const },
    include: {
      task: { select: { id: true, title: true, status: true } },
    },
  },
} satisfies Prisma.MeetingInclude;

type UserRecord = { id: string; email: string; name: string; title: string };
type TransactionRecord = Prisma.TransactionGetPayload<{ include: typeof transactionInclude }>;
type DocumentRecord = Prisma.DocumentGetPayload<{ include: typeof documentInclude }>;
type CommentRecord = Prisma.DocumentCommentGetPayload<{ include: { author: { select: typeof userSelect } } }>;
type TaskRecord = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;
type MeetingRecord = Prisma.MeetingGetPayload<{ include: typeof meetingInclude }>;

export function toUser(user: UserRecord): UserDto {
  return { id: user.id, email: user.email, name: user.name, title: user.title };
}

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

export function toTransaction(row: TransactionRecord): TransactionDto {
  return {
    id: row.id,
    externalId: row.externalId,
    amount: row.amount.toFixed(2),
    currency: row.currency,
    type: row.type,
    channel: row.channel,
    occurredAt: row.occurredAt.toISOString(),
    counterparty: row.counterparty,
    counterpartyAccount: row.counterpartyAccount,
    reference: row.reference,
    category: row.category,
    notes: row.notes,
    syncStatus: row.syncStatus,
    enrichedAt: iso(row.enrichedAt),
    enrichedBy: row.enrichedBy ? toUser(row.enrichedBy) : null,
    documentCount: row._count.documents,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toComment(row: CommentRecord): DocumentCommentDto {
  return {
    id: row.id,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    author: toUser(row.author),
  };
}

export function toDocument(row: DocumentRecord): DocumentDto {
  return {
    id: row.id,
    title: row.title,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    kind: row.kind,
    status: row.status,
    uploader: toUser(row.uploader),
    reviewer: row.reviewer ? toUser(row.reviewer) : null,
    transactionId: row.transactionId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    commentCount: row._count.comments,
  };
}

export function toDocumentDetail(row: DocumentRecord, comments: CommentRecord[]): DocumentDetailDto {
  return { ...toDocument(row), comments: comments.map(toComment) };
}

export function toTask(row: TaskRecord): TaskDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    deadline: iso(row.deadline),
    assignee: row.assignee ? toUser(row.assignee) : null,
    createdBy: toUser(row.createdBy),
    locationLat: row.locationLat?.toString() ?? null,
    locationLng: row.locationLng?.toString() ?? null,
    locationLabel: row.locationLabel,
    mapsUrl: row.mapsUrl,
    meeting: row.meetingPoint
      ? { id: row.meetingPoint.meeting.id, title: row.meetingPoint.meeting.title, pointId: row.meetingPoint.id }
      : null,
    documents: row.documents.map((link) => ({
      id: link.document.id,
      title: link.document.title,
      kind: link.document.kind,
    })),
    transactions: row.transactions.map((link) => ({
      id: link.transaction.id,
      externalId: link.transaction.externalId,
      amount: link.transaction.amount.toFixed(2),
      currency: link.transaction.currency,
      type: link.transaction.type,
      counterparty: link.transaction.counterparty,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toMeeting(row: MeetingRecord): MeetingDto {
  return {
    id: row.id,
    title: row.title,
    heldAt: row.heldAt.toISOString(),
    summary: row.summary,
    createdBy: toUser(row.createdBy),
    points: row.points.map((point) => ({
      id: point.id,
      body: point.body,
      position: point.position,
      task: point.task ? { id: point.task.id, title: point.task.title, status: point.task.status } : null,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toMilestone(row: { id: string; title: string; occursAt: Date; description: string }): MilestoneDto {
  return {
    id: row.id,
    title: row.title,
    occursAt: row.occursAt.toISOString(),
    description: row.description,
  };
}

export function toNotification(row: {
  id: string;
  type: NotificationDto["type"];
  title: string;
  body: string;
  readAt: Date | null;
  entityType: string | null;
  entityId: string | null;
  createdAt: Date;
}): NotificationDto {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    readAt: iso(row.readAt),
    entityType: row.entityType,
    entityId: row.entityId,
    createdAt: row.createdAt.toISOString(),
  };
}
