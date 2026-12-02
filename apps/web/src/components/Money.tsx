"use client";

import NumberFlow from "@number-flow/react";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui";

export function Money({
  amount,
  currency,
  sign,
  flow,
  className,
}: {
  amount: string | number;
  currency: string;
  sign?: "+" | "−";
  flow?: "in" | "out";
  className?: string;
}) {
  const parsed = typeof amount === "number" ? amount : Number(amount);
  const target = Number.isFinite(parsed) ? parsed : 0;
  const [value, setValue] = useState(0);

  useEffect(() => {
    setValue(target);
  }, [target]);

  const resolvedSign = sign ?? (flow === "in" ? "+" : flow === "out" ? "−" : undefined);

  return (
    <span
      className={cx(
        "inline-flex items-baseline whitespace-nowrap font-semibold tabular-nums tracking-[-0.01em]",
        flow === "in" ? "text-success-foreground" : flow === "out" ? "text-destructive-foreground" : "text-foreground",
        className,
      )}
    >
      <NumberFlow
        className={cx("money-flow", flow === "in" && "money-in", flow === "out" && "money-out")}
        value={value}
        locales="en-US"
        format={{
          style: "decimal",
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
          useGrouping: true,
        }}
        prefix={resolvedSign}
        suffix={`\u202F${currency}`}
      />
    </span>
  );
}
