"use client";

import { useState } from "react";
import { CheckCircle2, Compass, Crosshair, ExternalLink, Link2, LoaderCircle, MapPin, Navigation } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  coordinatesMapUrl,
  extractCoordinatesFromGoogleMapsUrl,
  isGoogleMapsLink,
  isValidCoordinates,
} from "@/lib/location";

export interface MosqueLocationValue {
  googleMapsUrl: string;
  latitude: string;
  longitude: string;
}

interface LocationAssistantProps {
  value: MosqueLocationValue;
  onChange: (value: MosqueLocationValue) => void;
  idPrefix?: string;
}

const steps = [
  "Open Google Maps and search for the mosque.",
  "Select the correct mosque pin and check it against the address.",
  "Tap Share, then Copy link. Paste that link below.",
];

/**
 * Phone-friendly Google Maps helper used by manager registration and mosque
 * editors. Coordinates are optional when a share link is supplied, but both
 * are captured whenever the browser can determine them.
 */
export function LocationAssistant({ value, onChange, idPrefix = "mosque-location" }: LocationAssistantProps) {
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function updateUrl(raw: string) {
    setError("");
    setMessage("");
    const directCoordinates = extractCoordinatesFromGoogleMapsUrl(raw);
    const plainCoordinates = !/^https?:\/\//i.test(raw.trim()) && directCoordinates;
    const next: MosqueLocationValue = {
      ...value,
      googleMapsUrl: plainCoordinates ? coordinatesMapUrl(directCoordinates.latitude, directCoordinates.longitude) : raw,
    };
    if (directCoordinates) {
      next.latitude = String(directCoordinates.latitude);
      next.longitude = String(directCoordinates.longitude);
      setMessage("Location pin detected. Check the preview before saving.");
    } else if (raw.trim() && isGoogleMapsLink(raw)) {
      setMessage("Share link saved. The link will be used for directions even without coordinates.");
    } else if (raw.trim()) {
      setError("Use a full https:// Google Maps link, or paste coordinates such as 28.84, 78.78.");
    }
    onChange(next);
  }

  function updateCoordinate(field: "latitude" | "longitude", raw: string) {
    setError("");
    const next = { ...value, [field]: raw };
    const latitude = Number(next.latitude);
    const longitude = Number(next.longitude);
    if (next.latitude.trim() && next.longitude.trim() && isValidCoordinates(latitude, longitude)) {
      next.googleMapsUrl = coordinatesMapUrl(latitude, longitude);
      setMessage("Coordinates added and the direction link was updated.");
    } else {
      setMessage("");
    }
    onChange(next);
  }

  function useCurrentLocation() {
    setError("");
    setMessage("");
    if (!("geolocation" in navigator)) {
      setError("This browser does not support automatic location. Paste the mosque's Google Maps link instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = Number(position.coords.latitude.toFixed(7));
        const longitude = Number(position.coords.longitude.toFixed(7));
        onChange({
          latitude: String(latitude),
          longitude: String(longitude),
          googleMapsUrl: coordinatesMapUrl(latitude, longitude),
        });
        setMessage(`Current location captured${Number.isFinite(position.coords.accuracy) ? ` (about ${Math.round(position.coords.accuracy)} m accuracy)` : ""}. Confirm that you are at the mosque before saving.`);
        setLocating(false);
      },
      (cause) => {
        setError(cause.code === cause.PERMISSION_DENIED
          ? "Location permission was not granted. You can still paste the mosque's Google Maps share link."
          : "Your location could not be determined. Move near an open area or paste the Google Maps share link.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  }

  const previewUrl = value.googleMapsUrl.trim() && isGoogleMapsLink(value.googleMapsUrl)
    ? value.googleMapsUrl
    : value.latitude && value.longitude && isValidCoordinates(Number(value.latitude), Number(value.longitude))
      ? coordinatesMapUrl(Number(value.latitude), Number(value.longitude))
      : "";

  return <div className="rounded-[24px] border border-emerald-950/10 bg-emerald-950/[.025] p-4 dark:border-white/10 dark:bg-white/[.025] sm:p-5">
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"><MapPin size={18} /></span>
      <div>
        <h3 className="font-display text-[17px] font-bold">Mosque location</h3>
        <p className="mt-1 text-[13px] leading-6 text-slate-500">Add a Google Maps pin so visitors can open reliable directions.</p>
      </div>
    </div>

    <ol className="mt-4 space-y-2.5">
      {steps.map((step, index) => <li key={step} className="flex items-start gap-3 text-[13px] leading-6 text-slate-600 dark:text-slate-300">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-champagne/20 text-[11px] font-bold text-champagne-dark dark:text-champagne">{index + 1}</span>
        <span>{step}</span>
      </li>)}
    </ol>

    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
      <a href="https://www.google.com/maps" target="_blank" rel="noreferrer" className="secondary-button !min-h-11 flex-1 !px-4 !text-[13px]"><ExternalLink size={15} />Open Google Maps</a>
      <button type="button" onClick={useCurrentLocation} disabled={locating} className="secondary-button !min-h-11 flex-1 !px-4 !text-[13px]">
        {locating ? <LoaderCircle size={15} className="animate-spin" /> : <Crosshair size={15} />}
        {locating ? "Locating…" : "Use current location"}
      </button>
    </div>
    <p className="mt-2 text-[11px] leading-5 text-slate-400">Use current location only while you are physically at the mosque. Browser location must be allowed; it is never shared publicly.</p>

    <label htmlFor={`${idPrefix}-url`} className="mt-5 block">
      <span className="label">Google Maps share link</span>
      <span className="relative block">
        <Link2 size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          id={`${idPrefix}-url`}
          className="field !pl-10"
          value={value.googleMapsUrl}
          onChange={(event) => updateUrl(event.target.value)}
          placeholder="https://maps.app.goo.gl/… or https://www.google.com/maps/…"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </span>
    </label>

    <div className="mt-3 grid grid-cols-2 gap-3">
      <label htmlFor={`${idPrefix}-latitude`}><span className="label">Latitude</span><input id={`${idPrefix}-latitude`} className="field" value={value.latitude} onChange={(event) => updateCoordinate("latitude", event.target.value)} inputMode="decimal" placeholder="28.8400" /></label>
      <label htmlFor={`${idPrefix}-longitude`}><span className="label">Longitude</span><input id={`${idPrefix}-longitude`} className="field" value={value.longitude} onChange={(event) => updateCoordinate("longitude", event.target.value)} inputMode="decimal" placeholder="78.7800" /></label>
    </div>

    {(message || error) && <p role={error ? "alert" : "status"} className={cn("mt-3 flex items-start gap-2 rounded-[15px] p-3 text-[12px] leading-5", error ? "bg-rose-50 text-rose-800 dark:bg-rose-400/10 dark:text-rose-100" : "bg-emerald-50 text-emerald-900 dark:bg-emerald-400/10 dark:text-emerald-100")}>
      {error ? <Compass size={15} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={15} className="mt-0.5 shrink-0" />}
      <span>{error || message}</span>
    </p>}

    {previewUrl && <a href={previewUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 text-[13px] font-bold text-emerald-800 dark:text-champagne"><Navigation size={15} />Preview direction pin<ExternalLink size={13} /></a>}
  </div>;
}