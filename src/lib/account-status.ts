export type AccountStatus = {
  status?: string;
  displayName?: string;
  mosqueId?: string;
  reviewNote?: string;
  rejectionReason?: string;
  email?: string;
  role?: string;
} | null;

type AccountRecord = Record<string, unknown> | null;

/**
 * A registration creates a pending users document before review. Review
 * decisions are stored on zimmedar_requests, so the request must take
 * precedence until the user profile itself becomes active.
 */
export function selectAccountStatus(input: {
  profile: AccountRecord;
  request: AccountRecord;
  emailVerified: boolean;
  email?: string;
}): AccountStatus {
  const profileStatus = typeof input.profile?.status === "string" ? input.profile.status : "";
  // Active and restricted profiles are authoritative. A request may still say
  // "approved" after an admin suspends/revokes the profile, so it must not mask
  // the current access state. While the profile is pending, the request carries
  // the latest pre-approval decision and evidence note.
  if (profileStatus && profileStatus !== "pending") return input.profile as AccountStatus;
  if (input.request) return input.request as AccountStatus;
  // A pending profile without a request is an incomplete registration, not an
  // application that is already under review.
  if (input.profile) {
    return { status: "not-found", email: input.email ?? "" };
  }
  return {
    status: input.emailVerified ? "not-found" : "email-unverified",
    email: input.email ?? "",
  };
}
