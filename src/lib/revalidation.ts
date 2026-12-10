import "server-only";

import { revalidatePath } from "next/cache";

/**
 * Refreshes public pages after a successful privileged write. Revalidation is
 * best-effort: the persisted Firestore write remains the source of truth and a
 * route-level cache refresh failure must not turn it into a false failure.
 */
export function refreshPublicPages(paths: string[]) {
  for (const path of new Set(paths)) {
    try {
      revalidatePath(path);
    } catch {
      // Dynamic API routes may not have a static-generation store in tests or
      // preview tooling. Pages still use their normal revalidation interval.
    }
  }
}
