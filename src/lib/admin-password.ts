import "server-only";

/**
 * Re-verifies the administrator's password through Firebase Auth's REST API.
 * The password is used only for this request, never logged or stored.
 */
export async function verifyAdminPassword(
  email: string,
  password: string,
  expectedUid: string,
): Promise<boolean> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey || !email || !password) return false;
  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
        cache: "no-store",
      },
    );
    if (!response.ok) return false;
    const result = await response.json() as { localId?: string; email?: string; registered?: boolean };
    return result.localId === expectedUid
      && result.email?.trim().toLowerCase() === email.trim().toLowerCase();
  } catch {
    return false;
  }
}