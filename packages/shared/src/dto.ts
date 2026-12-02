import type {
  DocumentKind,
  DocumentStatus,
  NotificationType,
  SyncStatus,
  TaskPriority,
  TaskStatus,
  TransactionChannel,
  TransactionType,
} from "./schemas";

export type UserDto = {
  id: string;
  email: string;
  name: string;
  title: string;
};

export type TransactionDto = {
  id: string;
  externalId: string;
  amount: string;
  currency: string;
  type: TransactionType;
  channel: TransactionChannel;
  occurredAt: string;
  counterparty: string;
  counterpartyAccount: string | null;
  reference: string | null;
  category: string | null;
  notes: string | null;
  syncStatus: SyncStatus;
  enrichedAt: string | null;
  enrichedBy: UserDto | null;
  documentCount: number;
  createdAt: string;
};

export type DocumentCommentDto = {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  author: UserDto;
};

export type DocumentDto = {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: DocumentKind;
  status: DocumentStatus;
  uploader: UserDto;
  reviewer: UserDto | null;
  transactionId: string | null;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
};

export type DocumentDetailDto = DocumentDto & {
  comments: DocumentCommentDto[];
};

export type TaskLinkDocumentDto = {
  id: string;
  title: string;
  kind: DocumentKind;
};

export type TaskLinkTransactionDto = {
  id: string;
  externalId: string;
  amount: string;
  currency: string;
  type: TransactionType;
  counterparty: string;
};

export type TaskDto = {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  deadline: string | null;
  assignee: UserDto | null;
  createdBy: UserDto;
  locationLat: string | null;
  locationLng: string | null;
  locationLabel: string | null;
  mapsUrl: string | null;
  meeting: { id: string; title: string; pointId: string } | null;
  documents: TaskLinkDocumentDto[];
  transactions: TaskLinkTransactionDto[];
  createdAt: string;
  updatedAt: string;
};

export type MeetingPointDto = {
  id: string;
  body: string;
  position: number;
  task: { id: string; title: string; status: TaskStatus } | null;
};

export type MeetingDto = {
  id: string;
  title: string;
  heldAt: string;
  summary: string;
  createdBy: UserDto;
  points: MeetingPointDto[];
  createdAt: string;
  updatedAt: string;
};

export type MilestoneDto = {
  id: string;
  title: string;
  occursAt: string;
  description: string;
};

export type NotificationDto = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  readAt: string | null;
  entityType: string | null;
  entityId: string | null;
  createdAt: string;
};

export type CalendarTaskDto = {
  id: string;
  title: string;
  deadline: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeName: string | null;
};

export type CalendarMeetingDto = {
  id: string;
  title: string;
  heldAt: string;
  createdByName: string;
};

export type CalendarDto = {
  tasks: CalendarTaskDto[];
  meetings: CalendarMeetingDto[];
  milestones: MilestoneDto[];
};

export type BalancePointDto = {
  date: string;
  balance: string;
};

export type DashboardBalanceDto = {
  currency: string;
  current: string;
  change30d: string;
  series: BalancePointDto[];
};

export type DashboardDto = {
  totals: { currency: string; inflow: string; outflow: string }[];
  balance: DashboardBalanceDto;
  openTasks: number;
  overdueTasks: number;
  pendingReviews: number;
  recentTransactions: TransactionDto[];
  upcomingTasks: {
    id: string;
    title: string;
    deadline: string;
    priority: TaskPriority;
    status: TaskStatus;
    assigneeName: string | null;
  }[];
};

export type ListDto<T> = { data: T[]; total: number };
export type ItemDto<T> = { data: T };

export type LoginResultDto = {
  token: string;
  user: UserDto;
};
