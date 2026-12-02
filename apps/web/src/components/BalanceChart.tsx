"use client";

import type { BalancePointDto } from "@tensae/shared";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Money } from "@/components/Money";

const WIDTH = 640;
const HEIGHT = 168;
const TOP = 12;
const BOTTOM = 8;

export function BalanceChart({ series, currency }: { series: BalancePointDto[]; currency: string }) {
  const points = series ?? [];
  const values = points.map((point) => Number(point.balance));
  const { points: plotted, baseline } = plot(values);
  const line = toLine(plotted);
  const { above, below } = splitAreas(plotted, baseline);
  const start = points[0]?.date;
  const startLabel = start ? formatDay(start) : "";
  const svgRef = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const selected = active != null ? points[active] : null;
  const marker = active != null ? plotted[active] : null;
  const left = marker ? (marker[0] / WIDTH) * 100 : 0;
  const top = marker ? (marker[1] / HEIGHT) * 100 : 0;

  function pick(clientX: number, width: number): void {
    if (points.length === 0 || width <= 0) return;
    const ratio = Math.min(1, Math.max(0, clientX / width));
    const index = Math.round(ratio * (points.length - 1));
    setActive(index);
  }

  function onPointer(event: PointerEvent<SVGSVGElement>): void {
    const rect = event.currentTarget.getBoundingClientRect();
    pick(event.clientX - rect.left, rect.width);
  }

  return (
    <div>
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label="Balance over the last 30 days. Hover or tap a point to read that day's total."
          tabIndex={0}
          className="h-40 w-full cursor-crosshair text-foreground outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
          preserveAspectRatio="none"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            onPointer(event);
          }}
          onPointerMove={(event) => {
            if (event.pointerType !== "mouse" && !event.currentTarget.hasPointerCapture(event.pointerId)) return;
            onPointer(event);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse" && document.activeElement !== svgRef.current) setActive(null);
          }}
          onFocus={() => setActive((current) => current ?? points.length - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={(event: KeyboardEvent<SVGSVGElement>) => {
            if (points.length === 0) return;
            const current = active ?? points.length - 1;
            if (event.key === "ArrowRight" || event.key === "ArrowUp") {
              event.preventDefault();
              setActive(Math.min(points.length - 1, current + 1));
            } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
              event.preventDefault();
              setActive(Math.max(0, current - 1));
            } else if (event.key === "Home") {
              event.preventDefault();
              setActive(0);
            } else if (event.key === "End") {
              event.preventDefault();
              setActive(points.length - 1);
            }
          }}
        >
          {above ? <path d={above} fill="var(--success)" opacity="0.22" /> : null}
          {below ? <path d={below} fill="var(--destructive)" opacity="0.22" /> : null}
          <line
            x1="0"
            x2={WIDTH}
            y1={baseline}
            y2={baseline}
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          {marker ? (
            <line
              x1={marker[0]}
              x2={marker[0]}
              y1={TOP}
              y2={HEIGHT - BOTTOM}
              stroke="currentColor"
              strokeOpacity="0.28"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
        {selected && marker ? (
          <>
            <span
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-card"
              style={{ left: `${left}%`, top: `${top}%` }}
            />
            <div
              className="pointer-events-none absolute top-2 z-10 rounded-lg bg-surface px-2.5 py-1.5 shadow-sm"
              style={{
                left: `${left}%`,
                transform: left > 72 ? "translateX(-100%)" : left < 18 ? "translateX(0)" : "translateX(-50%)",
              }}
            >
              <p className="text-[11px] text-muted-foreground">{formatDay(selected.date, true)}</p>
              <Money amount={selected.balance} currency={currency} className="text-sm" />
            </div>
          </>
        ) : null}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
        <span>{startLabel}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

function formatDay(iso: string, withToday = false): string {
  const date = new Date(`${iso}T00:00:00`);
  const today = new Date();
  if (withToday && date.toDateString() === today.toDateString()) return "Today";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function plot(values: number[]): { points: Array<[number, number]>; baseline: number } {
  const safe = values.length > 0 ? values : [0];
  let min = Math.min(...safe, 0);
  let max = Math.max(...safe, 0);
  if (min === max) {
    min -= 1;
    max += 1;
  } else {
    const pad = (max - min) * 0.12;
    min -= pad;
    max += pad;
  }
  const span = max - min;
  const yFor = (value: number) => TOP + (1 - (value - min) / span) * (HEIGHT - TOP - BOTTOM);
  return {
    baseline: yFor(0),
    points: safe.map((value, index) => {
      const x = safe.length === 1 ? WIDTH / 2 : (index / (safe.length - 1)) * WIDTH;
      return [x, yFor(value)];
    }),
  };
}

function splitAreas(points: Array<[number, number]>, baseline: number): { above: string; below: string } {
  const aboveSegs: Array<Array<[number, number]>> = [];
  const belowSegs: Array<Array<[number, number]>> = [];
  let above: Array<[number, number]> = [];
  let below: Array<[number, number]> = [];

  function close(): void {
    if (above.length > 1) aboveSegs.push(above);
    if (below.length > 1) belowSegs.push(below);
    above = [];
    below = [];
  }

  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const previous = index > 0 ? points[index - 1] : null;
    if (previous) {
      const previousAbove = previous[1] <= baseline;
      const currentAbove = current[1] <= baseline;
      if (previousAbove !== currentAbove) {
        const rise = current[1] - previous[1];
        const t = rise === 0 ? 0 : (baseline - previous[1]) / rise;
        const cross: [number, number] = [previous[0] + (current[0] - previous[0]) * t, baseline];
        if (previousAbove) {
          above.push(cross);
          aboveSegs.push(above);
          above = [];
          below = [cross];
        } else {
          below.push(cross);
          belowSegs.push(below);
          below = [];
          above = [cross];
        }
      }
    }
    if (current[1] <= baseline) above.push(current);
    else below.push(current);
  }
  close();

  return { above: toAreas(aboveSegs, baseline), below: toAreas(belowSegs, baseline) };
}

function toAreas(segments: Array<Array<[number, number]>>, baseline: number): string {
  return segments
    .map((segment) => {
      const start = segment[0];
      const end = segment[segment.length - 1];
      const edge = segment.map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
      return `${edge} L ${end[0].toFixed(2)} ${baseline.toFixed(2)} L ${start[0].toFixed(2)} ${baseline.toFixed(2)} Z`;
    })
    .join(" ");
}

function toLine(points: Array<[number, number]>): string {
  return points.map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
}
