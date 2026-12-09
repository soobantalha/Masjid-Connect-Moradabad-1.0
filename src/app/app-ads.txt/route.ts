import { NextResponse } from "next/server";

export function GET() {
  const publisher = process.env.ADSENSE_PUBLISHER_ID;
  const body = publisher
    ? `google.com, ${publisher}, DIRECT, f08c47fec0942fa0\n`
    : "# No approved AdSense publisher configured. Add ADSENSE_PUBLISHER_ID after approval.\n";
  return new NextResponse(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
