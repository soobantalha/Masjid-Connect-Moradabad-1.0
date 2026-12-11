export interface Coordinates {
  latitude: number;
  longitude: number;
}

export function isValidCoordinates(latitude: number, longitude: number) {
  return Number.isFinite(latitude)
    && Number.isFinite(longitude)
    && latitude >= -90
    && latitude <= 90
    && longitude >= -180
    && longitude <= 180;
}

export function coordinatesMapUrl(latitude: number, longitude: number) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`;
}

function coordinatesFromText(value: string): Coordinates | null {
  const match = value.match(/(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  return isValidCoordinates(latitude, longitude) ? { latitude, longitude } : null;
}

/**
 * Extracts the pin from common full Google Maps URL formats. Short links such
 * as maps.app.goo.gl are intentionally kept as links: resolving them in the
 * browser would require a cross-origin network request.
 */
export function extractCoordinatesFromGoogleMapsUrl(input: string): Coordinates | null {
  const raw = input.trim();
  if (!raw) return null;

  const plain = coordinatesFromText(raw);
  if (plain && !/^https?:\/\//i.test(raw)) return plain;

  let decoded = raw;
  for (let index = 0; index < 2; index += 1) {
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      break;
    }
  }

  // Place URLs carry the exact place pin as !3d<lat>!4d<lng>. Prefer it over
  // the viewport because the user may have panned after selecting the mosque.
  const placePin = decoded.match(/!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/);
  if (placePin) {
    const latitude = Number(placePin[1]);
    const longitude = Number(placePin[2]);
    if (isValidCoordinates(latitude, longitude)) return { latitude, longitude };
  }

  // The map viewport in a full Google Maps URL: .../@28.8386,78.7732,17z
  const viewport = decoded.match(/@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/);
  if (viewport) {
    const latitude = Number(viewport[1]);
    const longitude = Number(viewport[2]);
    if (isValidCoordinates(latitude, longitude)) return { latitude, longitude };
  }

  try {
    const url = new URL(raw);
    for (const key of ["q", "query", "ll", "destination", "daddr", "center"]) {
      const value = url.searchParams.get(key);
      if (!value) continue;
      const coordinates = coordinatesFromText(value);
      if (coordinates) return coordinates;
    }
  } catch {
    return null;
  }
  return null;
}

export function isGoogleMapsLink(input: string) {
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return host === "maps.app.goo.gl"
      || host === "goo.gl"
      || host === "maps.google.com"
      || host === "www.google.com"
      || host.endsWith(".google.com")
      || host === "google.com";
  } catch {
    return false;
  }
}
