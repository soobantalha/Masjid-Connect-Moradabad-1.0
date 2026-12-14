import { AccessError, requireSuperAdminAccess } from "@/lib/privileged-auth";
import { listAdminDevices, revokeAdminDevice } from "@/lib/admin-device";
import { hashAdminDeviceId } from "@/lib/admin-device";
import { isTrustedMutation, jsonResponse, readJsonBody, serverErrorMessage } from "@/lib/http";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const revokeSchema = z.object({ id: z.string().trim().min(1).max(256) }).strict();

export async function GET(request: Request) {
  try {
    const actor = await requireSuperAdminAccess();
    const deviceId = new URL(request.url).searchParams.get("deviceId") ?? "";
    const currentId = /^[A-Za-z0-9_-]{16,200}$/.test(deviceId)
      ? `${actor.uid}_${hashAdminDeviceId(deviceId)}`
      : "";
    const devices = await listAdminDevices(actor.db, actor.uid);
    return jsonResponse({
      devices: devices.map((device) => ({ ...device, current: device.id === currentId })),
    });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    return jsonResponse({ error: serverErrorMessage(error, "Trusted devices could not be loaded.") }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin device actions are not allowed." }, { status: 403 });
  }
  try {
    const actor = await requireSuperAdminAccess();
    const body = await readJsonBody(request, revokeSchema, 2048);
    if (!body.success) return body.response;
    const revoked = await revokeAdminDevice(actor.db, { uid: actor.uid, id: body.data.id });
    if (!revoked) return jsonResponse({ error: "Trusted device not found." }, { status: 404 });
    await actor.db.collection("audit_logs").add({
      actorId: actor.uid,
      actorEmail: actor.email,
      actorName: actor.displayName,
      actorRole: actor.role,
      action: "admin_device.revoked",
      targetType: "admin_trusted_device",
      targetId: body.data.id,
      createdAt: new Date(),
    }).catch(() => undefined);
    return jsonResponse({ success: true });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    return jsonResponse({ error: serverErrorMessage(error, "The device could not be revoked.") }, { status: 500 });
  }
}
