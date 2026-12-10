import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";
import { clearPublicDataCaches } from "./server-data";

/**
 * Refreshes public pages after a successful privileged write. Revalidation is
 * best-effort: canonical writes and direct Sheets writes remain the source of
 * truth and a route-level cache refresh failure must not turn them into a false
 * failure. The long-lived mosque snapshot is refreshed only by this controlled
 * invalidation or its weekly safety interval.
 */
export function refreshPublicPages(paths: string[]) {
  try {
    clearPublicDataCaches();
    revalidateTag("mosques");
    revalidateTag("announcements");
    revalidateTag("events");
  } catch {
    // Cache invalidation is best-effort in isolated route tests.
  }
  for (const path of new Set(paths)) {
    try {
      revalidatePath(path);
    } catch {
      // Dynamic API routes may not have a static-generation store in tests or
      // preview tooling. Pages still use their normal revalidation interval.
    }
  }
}
