import { NextResponse } from "next/server";

export function GET() {
  const configured = process.env.ADSENSE_PUBLISHER_ID?.trim();
  const publisher = configured
    ? (configured.startsWith("pub-") ? configured : `pub-${configured.replace(/^ca-/, "")}`)
    : "pub-8208788223226061";
  const body = `google.com, ${publisher}, DIRECT, f08c47fec0942fa0\n`;
  return new NextResponse(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
