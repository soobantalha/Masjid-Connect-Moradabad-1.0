import { FieldValue } from "firebase-admin/firestore";
import { AccessError, requireSuperAdminAccess } from "@/lib/privileged-auth";
import { deleteFirebaseStorageFile } from "@/lib/firebase-health";
import { isTrustedMutation, jsonResponse, readJsonBody, serverErrorMessage } from "@/lib/http";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const deleteSchema = z.object({
  path: z.string().trim().min(1).max(1024),
  confirmation: z.string().trim().min(1).max(1024),
}).strict();

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin storage actions are not allowed." }, { status: 403 });
  }
  try {
    const actor = await requireSuperAdminAccess();
    const body = await readJsonBody(request, deleteSchema, 4096);
    if (!body.success) return body.response;
    if (body.data.confirmation !== body.data.path) {
      return jsonResponse({ error: "Type the exact file path to confirm deletion." }, { status: 400 });
    }
    const deleted = await deleteFirebaseStorageFile(body.data.path);
    try {
      await actor.db.collection("audit_logs").add({
        actorId: actor.uid,
        actorEmail: actor.email,
        actorName: actor.displayName,
        actorRole: actor.role,
        action: "firebase_storage.deleted",
        targetType: "storage_object",
        targetId: body.data.path,
        oldValues: { bucket: deleted.bucket, bytes: deleted.bytes },
        newValues: null,
        createdAt: FieldValue.serverTimestamp(),
      });
    } catch {
      // The file is already deleted; report success while noting audit failure.
      return jsonResponse({ success: true, ...deleted, auditRecorded: false });
    }
    return jsonResponse({ success: true, ...deleted, auditRecorded: true });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    return jsonResponse(
      { error: serverErrorMessage(error, "The Storage file could not be deleted.") },
      { status: 500 },
    );
  }
}
