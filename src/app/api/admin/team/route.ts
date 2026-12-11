import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { AccessError, requireSuperAdminAccess } from "@/lib/privileged-auth";
import { isTrustedMutation, jsonResponse, readJsonBody } from "@/lib/http";
import {
  ADMIN_ROLE_PRESETS,
  normalizeAdminPermissions,
  type AdminRole,
} from "@/lib/admin-permissions";
import { serializeRecord } from "@/lib/server-records";
import { deleteAdminTeamMemberDirect, syncAdminTeamMemberDirect } from "@/lib/google-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const teamActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save"),
    id: z.string().trim().min(3).max(180).optional(),
    displayName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(180),
    role: z.enum(["verifier", "editor", "analyst", "custom"]),
    permissions: z.array(z.string()).max(20).default([]),
    status: z.enum(["active", "suspended"]).default("active"),
  }).strict(),
  z.object({
    action: z.literal("setStatus"),
    id: z.string().trim().min(3).max(180),
    status: z.enum(["active", "suspended"]),
  }).strict(),
  z.object({
    action: z.literal("remove"),
    id: z.string().trim().min(3).max(180),
  }).strict(),
]);

function memberIdFor(email: string) {
  return email.trim().toLowerCase();
}

export async function GET() {
  try {
    const { db } = await requireSuperAdminAccess();
    const snapshot = await db.collection("admin_team_members").limit(200).get();
    const members = snapshot.docs
      .map((doc) => serializeRecord({ id: doc.id, ...doc.data() }))
      .sort((a, b) => String(a.displayName ?? "").localeCompare(String(b.displayName ?? "")));
    return jsonResponse({ members });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    return jsonResponse({ error: "Admin team members could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isTrustedMutation(request)) {
    return jsonResponse({ error: "Cross-origin team changes are not allowed." }, { status: 403 });
  }
  try {
    const actor = await requireSuperAdminAccess();
    const { uid, db, auth } = actor;
    const body = await readJsonBody(request, teamActionSchema);
    if (!body.success) return body.response;

    if (body.data.action === "save") {
      const emailLower = memberIdFor(body.data.email);
      const id = body.data.id ?? emailLower;
      if (id !== emailLower) {
        const existing = await db.collection("admin_team_members").doc(id).get();
        if (!existing.exists) throw new AccessError("Team member not found.", 404);
      }
      const role = body.data.role as Exclude<AdminRole, "super_admin">;
      const permissions = role === "custom"
        ? normalizeAdminPermissions(body.data.permissions)
        : ADMIN_ROLE_PRESETS[role];
      const ref = db.collection("admin_team_members").doc(id);
      const previous = await ref.get();
      const emailOwner = id === emailLower ? null : await db.collection("admin_team_members").doc(emailLower).get();
      if (emailOwner?.exists && emailOwner.id !== id) {
        throw new AccessError("Another team member already uses this email.", 409);
      }
      await ref.set({
        displayName: body.data.displayName,
        email: body.data.email.trim(),
        emailLower,
        role,
        permissions,
        status: body.data.status,
        invitedBy: previous.exists ? previous.data()?.invitedBy ?? uid : uid,
        createdAt: previous.exists ? previous.data()?.createdAt ?? FieldValue.serverTimestamp() : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      await db.collection("audit_logs").add({
        actorId: uid,
        actorEmail: actor.email,
        actorName: actor.displayName,
        actorRole: actor.role,
        action: previous.exists ? "admin_team.updated" : "admin_team.invited",
        targetType: "admin_team_member",
        targetId: id,
        oldValues: previous.exists ? previous.data() : null,
        newValues: { displayName: body.data.displayName, email: emailLower, role, permissions, status: body.data.status },
        createdAt: FieldValue.serverTimestamp(),
      });
      const saved = await ref.get();
      const sheetsSynced = await syncAdminTeamMemberDirect(id);
      return jsonResponse({ success: true, sheetsSynced, member: serializeRecord({ id, ...saved.data() }) });
    }

    const ref = db.collection("admin_team_members").doc(body.data.id);
    const snapshot = await ref.get();
    if (!snapshot.exists) throw new AccessError("Team member not found.", 404);
    const previous = snapshot.data() ?? {};

    if (body.data.action === "remove") {
      await ref.delete();
      if (typeof previous.uid === "string") await auth.revokeRefreshTokens(previous.uid);
      await db.collection("audit_logs").add({
        actorId: uid,
        actorEmail: actor.email,
        actorName: actor.displayName,
        actorRole: actor.role,
        action: "admin_team.removed",
        targetType: "admin_team_member",
        targetId: body.data.id,
        oldValues: previous,
        createdAt: FieldValue.serverTimestamp(),
      });
      const sheetsSynced = await deleteAdminTeamMemberDirect(body.data.id);
      return jsonResponse({ success: true, sheetsSynced, id: body.data.id });
    }

    await ref.set({
      status: body.data.status,
      updatedAt: FieldValue.serverTimestamp(),
      statusChangedBy: uid,
    }, { merge: true });
    if (body.data.status === "suspended" && typeof previous.uid === "string") {
      await auth.revokeRefreshTokens(previous.uid);
    }
    await db.collection("audit_logs").add({
      actorId: uid,
      actorEmail: actor.email,
      actorName: actor.displayName,
      actorRole: actor.role,
      action: `admin_team.${body.data.status}`,
      targetType: "admin_team_member",
      targetId: body.data.id,
      oldValues: { status: previous.status ?? null },
      newValues: { status: body.data.status },
      createdAt: FieldValue.serverTimestamp(),
    });
    const sheetsSynced = await syncAdminTeamMemberDirect(body.data.id);
    return jsonResponse({ success: true, sheetsSynced, id: body.data.id, status: body.data.status });
  } catch (error) {
    if (error instanceof AccessError) return jsonResponse({ error: error.message }, { status: error.status });
    console.error("Admin team update failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "The admin team could not be updated." }, { status: 500 });
  }
}