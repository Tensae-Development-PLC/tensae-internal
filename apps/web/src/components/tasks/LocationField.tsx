"use client";

import dynamic from "next/dynamic";
import { isGoogleMapsUrl } from "@tensae/shared";
import { Field } from "@/components/ui";

const LocationMap = dynamic(() => import("./LocationMap"), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse rounded-lg bg-muted" />,
});

export type LocationMode = "none" | "coordinates" | "link";

export type LocationDraft = {
  mode: LocationMode;
  lat: string;
  lng: string;
  label: string;
  mapsUrl: string;
};

export const emptyLocation: LocationDraft = { mode: "none", lat: "", lng: "", label: "", mapsUrl: "" };

export function locationPayload(draft: LocationDraft): {
  locationLat: number | null;
  locationLng: number | null;
  locationLabel: string | null;
  mapsUrl: string | null;
} {
  const label = draft.label.trim() ? draft.label.trim() : null;
  if (draft.mode === "coordinates") {
    return {
      locationLat: Number(draft.lat),
      locationLng: Number(draft.lng),
      locationLabel: label,
      mapsUrl: null,
    };
  }
  if (draft.mode === "link") {
    return { locationLat: null, locationLng: null, locationLabel: label, mapsUrl: draft.mapsUrl.trim() || null };
  }
  return { locationLat: null, locationLng: null, locationLabel: null, mapsUrl: null };
}

export function LocationField({
  value,
  onChange,
}: {
  value: LocationDraft;
  onChange: (next: LocationDraft) => void;
}) {
  const lat = Number(value.lat);
  const lng = Number(value.lng);
  const linkInvalid = value.mode === "link" && value.mapsUrl.trim().length > 0 && !isGoogleMapsUrl(value.mapsUrl.trim());

  return (
    <div className="space-y-3 rounded-xl bg-card p-3">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["none", "No location"],
            ["coordinates", "Map pin"],
            ["link", "Maps link"],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => onChange({ ...value, mode })}
            className={
              value.mode === mode
                ? "rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                : "rounded-full bg-surface px-3 py-1 text-xs text-muted-foreground"
            }
          >
            {label}
          </button>
        ))}
      </div>
      {value.mode === "coordinates" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Latitude">
              <input className="input font-mono" value={value.lat} onChange={(event) => onChange({ ...value, lat: event.target.value })} />
            </Field>
            <Field label="Longitude">
              <input className="input font-mono" value={value.lng} onChange={(event) => onChange({ ...value, lng: event.target.value })} />
            </Field>
          </div>
          <LocationMap
            lat={Number.isFinite(lat) ? lat : null}
            lng={Number.isFinite(lng) ? lng : null}
            onPick={(nextLat, nextLng) => onChange({ ...value, lat: String(nextLat), lng: String(nextLng) })}
          />
          <p className="text-xs text-muted-foreground">Click the map to drop a pin. Coordinates and a Maps link are not combined.</p>
        </>
      ) : null}
      {value.mode === "link" ? (
        <Field label="Google Maps link">
          <input
            className="input"
            placeholder="https://maps.app.goo.gl/…"
            value={value.mapsUrl}
            onChange={(event) => onChange({ ...value, mapsUrl: event.target.value })}
          />
          {linkInvalid ? <p className="mt-1 text-xs text-destructive-foreground">Use an https Google Maps link.</p> : null}
        </Field>
      ) : null}
      {value.mode !== "none" ? (
        <Field label="Place label">
          <input
            className="input"
            placeholder="Client office, registry, bank branch"
            value={value.label}
            onChange={(event) => onChange({ ...value, label: event.target.value })}
          />
        </Field>
      ) : null}
    </div>
  );
}
