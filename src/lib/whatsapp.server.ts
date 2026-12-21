import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { z } from "zod";

function checked<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}
export async function recoverWhatsapp() {
  checked(await db.rpc("recover_whatsapp_events"));
}
export async function receiveWhatsapp(delivery: string, event: string, payload: NonNullable<Json>) {
  checked(await db.from("whatsapp_webhook_events").upsert({ delivery_id: delivery, event, payload }, { onConflict: "delivery_id", ignoreDuplicates: true }));
  const result = await db.rpc("process_whatsapp_event", { _delivery: delivery });
  if (result.error) {
    checked(await db.from("whatsapp_webhook_events").update({ processing_error: result.error.message, last_attempt_at: new Date().toISOString() }).eq("delivery_id", delivery));
    throw new Error(result.error.message);
  }
  await recoverWhatsapp();
}
export async function whatsappRequest(path: string, body?: unknown) {
  const key = process.env["WHATSAPP_API_KEY"], auth = process.env["LOVABLE_API_KEY"];
  if (!key || !auth) throw new Error("WhatsApp connection is not configured");
  const response = await fetch(`https://connector-gateway.lovable.dev/whatsapp${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${auth}`, "X-Connection-Api-Key": key, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(8000),
  });
  const text = await response.text();
  if (!response.ok) {
    console.error(`WhatsApp provider error [${response.status}]: ${text}`);
    throw new Error(`WhatsApp provider error [${response.status}]: ${text}`);
  }
  return JSON.parse(text) as unknown;
}
const templatesSchema = z.object({ data: z.array(z.object({ name: z.string(), language: z.string(), status: z.string(), components: z.array(z.object({ type: z.string(), text: z.string().optional() })) })) });
export async function refreshWhatsappTemplate() {
  const config = checked(await db.from("whatsapp_config").select("*").eq("id", true).single());
  if (!config) throw new Error("WhatsApp settings are missing");
  const { data } = templatesSchema.parse(await whatsappRequest("/message_templates?limit=100"));
  const template = data.find(t => t.name === config.template_name && t.language === "en_US");
  // Only this exact shape can be sent by this app, not an arbitrary shared-account template.
  const valid = template?.components.length === 1 && template.components[0]?.type === "BODY" &&
    template.components[0]?.text?.includes("{{1}}") && !template.components[0]?.text?.includes("{{2}}");
  const status = template ? (valid ? template.status : "UNSUPPORTED_FORMAT") : "MISSING";
  checked(await db.from("whatsapp_config").update({ template_status: status, enabled: status === "APPROVED" && config.account_state === "connected" }).eq("id", true));
  return { status, accountState: config.account_state };
}
const sendSchema = z.object({ messages: z.array(z.object({ id: z.string().min(1) })).min(1) });
export async function dispatchWhatsapp(scope: { schoolId?: string; userId?: string }) {
  await recoverWhatsapp();
  const config = checked(await db.from("whatsapp_config").select("*").eq("id", true).single());
  if (!config) throw new Error("WhatsApp settings are missing");
  if (!config.enabled || config.template_status !== "APPROVED" || config.account_state !== "connected") return { sent: 0, failed: 0, status: config.template_status };
  // Never claim work until credentials are present; otherwise nothing can resume the reservation.
  if (!process.env["WHATSAPP_API_KEY"] || !process.env["LOVABLE_API_KEY"]) throw new Error("WhatsApp connection is not configured");
  const rows = checked(await db.rpc("claim_whatsapp", { ...(scope.schoolId ? { _school_id: scope.schoolId } : {}), ...(scope.userId ? { _user_id: scope.userId } : {}) })) ?? [];
  const results = await Promise.all(rows.map(async row => {
    let providerId: string;
    try {
      const response = sendSchema.parse(await whatsappRequest("/messages", { messaging_product: "whatsapp", to: row.recipient, type: "template", template: { name: config.template_name, language: { code: "en_US" }, components: [{ type: "body", parameters: [{ type: "text", text: row.alert_label }] }] } }));
      providerId = response.messages[0]!.id;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown send outcome";
      // Provider rejection is known-failed. Transport/parse errors may already have sent: do not resend blindly.
      const state = message.startsWith("WhatsApp provider error") ? "failed" : "unresolved";
      checked(await db.from("whatsapp_outbox").update({ state, error: { message } }).eq("id", row.id));
      return false;
    }
    checked(await db.from("whatsapp_outbox").update({ provider_id: providerId, state: "accepted" }).eq("id", row.id));
    checked(await db.rpc("reconcile_whatsapp", { _provider_id: providerId }));
    return true;
  }));
  return { sent: results.filter(Boolean).length, failed: results.filter(v => !v).length, status: config.template_status };
}
