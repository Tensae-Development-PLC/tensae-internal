"use client";

import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { useEffect } from "react";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

const buttonTones = {
  primary: "gap-2 rounded-lg bg-primary px-3 py-2 text-primary-foreground hover:bg-primary-hover",
  ghost: "gap-2 rounded-lg border border-border bg-card px-3 py-2 text-foreground hover:bg-muted",
  danger: "gap-2 rounded-lg border border-transparent bg-destructive-muted px-3 py-2 text-destructive-foreground hover:bg-muted",
  accent: "gap-2.5 rounded-lg bg-accent px-2.5 py-1.5 text-accent-foreground hover:opacity-90",
} as const;

export function Button({
  tone = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof buttonTones }) {
  return (
    <button
      type={type}
      className={cx(
        "inline-flex items-center justify-center text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        buttonTones[tone],
        className,
      )}
      {...props}
    />
  );
}

const badgeTones = {
  zinc: "border-transparent bg-secondary text-muted-foreground",
  emerald: "border-transparent bg-success-muted text-success-foreground",
  rose: "border-transparent bg-destructive-muted text-destructive-foreground",
  amber: "border-transparent bg-warning-muted text-warning-foreground",
  sky: "border-transparent bg-info-muted text-info-foreground",
} as const;

export function Badge({
  children,
  tone = "zinc",
}: {
  children: ReactNode;
  tone?: keyof typeof badgeTones;
}) {
  return (
    <span className={cx("inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium", badgeTones[tone])}>
      {children}
    </span>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export function TextArea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx("input min-h-28 resize-y", className)} {...props} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx("input", className)} {...props} />;
}

export function InlineLock({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={cx("inline-flex items-baseline whitespace-nowrap", className)}>{children}</span>;
}

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · Tensae`;
  }, [title]);
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 pl-11 pr-12 md:pl-0">
      <h1 className="text-lg font-semibold tracking-tight text-foreground">{title}</h1>
      {action}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="card px-6 py-12 text-center">
      <p className="text-pretty text-sm font-medium tracking-[-0.01em] text-foreground">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-pretty text-sm leading-[1.55] tracking-[-0.01em] text-muted-foreground">{body}</p>
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return <p className="rounded-lg bg-destructive-muted px-3 py-2 text-sm text-destructive-foreground">{message}</p>;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  compact = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  compact?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:p-8">
      <button type="button" aria-label="Close dialog" className="absolute inset-0 bg-overlay" onClick={onClose} />
      <div className={cx("relative z-10 mt-6 w-full border border-border bg-card shadow-xl", compact ? "max-w-lg rounded-md" : "max-w-2xl rounded-2xl")}>
        <div className={cx("flex items-center justify-between border-b border-border", compact ? "px-3 py-2" : "px-5 py-4")}>
          <h2 className={cx("text-pretty font-semibold tracking-tight text-foreground", compact ? "text-sm" : "text-base")}>{title}</h2>
          <button type="button" onClick={onClose} className="text-sm text-muted-foreground hover:text-foreground">
            Close
          </button>
        </div>
        <div className={cx("overflow-y-auto", compact ? "max-h-[70vh] px-3 py-1" : "max-h-[78vh] px-5 py-4")}>{children}</div>
      </div>
    </div>
  );
}
