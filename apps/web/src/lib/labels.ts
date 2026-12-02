import type { DocumentKind, DocumentStatus, TaskPriority, TaskStatus } from "@tensae/shared";

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  IN_REVIEW: "In review",
  DONE: "Done",
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export const DOCUMENT_STATUS_LABEL: Record<DocumentStatus, string> = {
  PENDING: "Pending",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Approved",
};

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  VAT_RECEIPT: "VAT receipt",
  INVOICE: "Invoice",
  BANK_SLIP: "Bank slip",
  CONTRACT: "Contract",
  SCAN: "Scan",
  OTHER: "Other",
};
