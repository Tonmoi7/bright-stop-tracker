import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const MAX_BODY_BYTES = 4 * 1024 * 1024;

const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

class WebhookPayloadTooLargeError extends Error {
  constructor() {
    super("Webhook payload exceeds the size limit");
    this.name = "WebhookPayloadTooLargeError";
  }
}

function checked<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

async function readWebhookBody(request: Request, maxBytes: number): Promise<Uint8Array> {
  const declaredLength = Number(request.headers.get("content-length"));

  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new WebhookPayloadTooLargeError();
  }

  const reader = request.body?.getReader();

  if (!reader) return new Uint8Array();

  const chunks: Uint8Array[] = [];
  let size = 0;

  while (true) {
    const { done, value } = await reader.read();

    if (done) break;

    size += value.byteLength;

    if (size > maxBytes) {
      await reader.cancel();
      throw new WebhookPayloadTooLargeError();
    }

    chunks.push(value);
  }

  const body = new Uint8Array(size);
  let offset = 0;

  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return body;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;

  let difference = 0;

  for (let i = 0; i < a.length; i++) {
    difference |= a[i]! ^ b[i]!;
  }

  return difference === 0;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) {
    return null;
  }

  const result = new Uint8Array(hex.length / 2);

  for (let i = 0; i < result.length; i++) {
    result[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }

  return result;
}

async function verifyMetaWebhookSignature(
  body: Uint8Array,
  signature: string | null,
  appSecret: string,
): Promise<boolean> {
  if (!signature?.startsWith("sha256=")) return false;

  const received = hexToBytes(signature.slice(7));

  if (!received || received.length !== 32) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  // Copy into a fresh ArrayBuffer for Deno Web Crypto compatibility.
  const bodyBuffer = new Uint8Array(body).buffer;

  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, bodyBuffer));

  return constantTimeEqual(expected, received);
}

function verifyWebhookToken(expected: string, received: string | null): boolean {
  if (!received) return false;

  return constantTimeEqual(new TextEncoder().encode(expected), new TextEncoder().encode(received));
}

function whatsappWebhookEvent(payload: unknown): string {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("entry" in payload) ||
    !Array.isArray(payload.entry)
  ) {
    return "whatsapp.ignored";
  }

  const entry = payload.entry[0];

  if (
    typeof entry !== "object" ||
    entry === null ||
    !("changes" in entry) ||
    !Array.isArray(entry.changes)
  ) {
    return "whatsapp.ignored";
  }

  const change = entry.changes[0];

  if (
    typeof change !== "object" ||
    change === null ||
    !("field" in change) ||
    typeof change.field !== "string"
  ) {
    return "whatsapp.ignored";
  }

  if (change.field === "message_template_status_update") {
    return "whatsapp.template_status";
  }

  if (change.field === "account_update") {
    return "whatsapp.account_update";
  }

  if (
    change.field === "messages" &&
    "value" in change &&
    typeof change.value === "object" &&
    change.value !== null
  ) {
    const value = change.value;

    if ("statuses" in value && Array.isArray(value.statuses)) {
      return "whatsapp.status";
    }
  }

  return "whatsapp.ignored";
}

function whatsappWebhookEvents(
  payload: unknown,
): Array<{ event: string; payload: Record<string, unknown> }> {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return [{ event: "whatsapp.ignored", payload: {} }];
  }

  const root = payload as Record<string, unknown>;

  if (!Array.isArray(root["entry"])) {
    return [{ event: "whatsapp.ignored", payload: root }];
  }

  const events: Array<{
    event: string;
    payload: Record<string, unknown>;
  }> = [];

  for (const entry of root["entry"]) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      continue;
    }

    const entryRecord = entry as Record<string, unknown>;

    if (!Array.isArray(entryRecord["changes"])) continue;

    for (const change of entryRecord["changes"]) {
      const eventPayload = {
        ...root,
        entry: [{ ...entryRecord, changes: [change] }],
      };

      events.push({
        event: whatsappWebhookEvent(eventPayload),
        payload: eventPayload,
      });
    }
  }

  return events.length ? events : [{ event: "whatsapp.ignored", payload: root }];
}

async function webhookDeliveryId(body: Uint8Array, componentIndex = 0): Promise<string> {
  const input =
    componentIndex > 0
      ? new Uint8Array([...body, 0, ...new TextEncoder().encode(String(componentIndex))])
      : body;

  // Copy into a fresh ArrayBuffer for Deno Web Crypto compatibility.
  const inputBuffer = new Uint8Array(input).buffer;

  const hash = await crypto.subtle.digest("SHA-256", inputBuffer);

  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function recoverWhatsapp() {
  checked(await db.rpc("recover_whatsapp_events"));
}

async function receiveWhatsapp(delivery: string, event: string, payload: Record<string, unknown>) {
  checked(
    await db.from("whatsapp_webhook_events").upsert(
      {
        delivery_id: delivery,
        event,
        payload,
      },
      {
        onConflict: "delivery_id",
        ignoreDuplicates: true,
      },
    ),
  );

  const result = await db.rpc("process_whatsapp_event", {
    _delivery: delivery,
  });

  if (result.error) {
    checked(
      await db
        .from("whatsapp_webhook_events")
        .update({
          processing_error: result.error.message,
          last_attempt_at: new Date().toISOString(),
        })
        .eq("delivery_id", delivery),
    );

    throw new Error(result.error.message);
  }

  await recoverWhatsapp();
}

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

Deno.serve(async (request: Request) => {
  const verifyToken = Deno.env.get("WHATSAPP_WEBHOOK_VERIFY_TOKEN");

  if (!verifyToken) {
    return textResponse("Webhook unavailable", 503);
  }

  if (request.method === "GET") {
    const url = new URL(request.url);

    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");

    if (mode !== "subscribe" || !challenge || !verifyWebhookToken(verifyToken, token)) {
      return textResponse("Forbidden", 403);
    }

    return textResponse(challenge, 200);
  }

  if (request.method !== "POST") {
    return textResponse("Method not allowed", 405);
  }

  const appSecret = Deno.env.get("WHATSAPP_APP_SECRET");

  if (!appSecret) {
    return textResponse("Webhook unavailable", 503);
  }

  try {
    const body = await readWebhookBody(request, MAX_BODY_BYTES);

    const validSignature = await verifyMetaWebhookSignature(
      body,
      request.headers.get("X-Hub-Signature-256"),
      appSecret,
    );

    if (!validSignature) {
      return textResponse("Invalid signature", 401);
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(new TextDecoder().decode(body));
    } catch {
      return textResponse("Invalid JSON", 400);
    }

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed) ||
      ("entry" in parsed && !Array.isArray((parsed as Record<string, unknown>)["entry"]))
    ) {
      return textResponse("Invalid payload", 400);
    }

    const events = whatsappWebhookEvents(parsed);

    for (let index = 0; index < events.length; index++) {
      const event = events[index]!;

      const delivery = await webhookDeliveryId(body, index);

      await receiveWhatsapp(delivery, event.event, event.payload);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        ...(events.every(({ event }) => event === "whatsapp.ignored") ? { ignored: true } : {}),
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    if (error instanceof WebhookPayloadTooLargeError) {
      return textResponse("Payload too large", 413);
    }

    console.error("WhatsApp inbox processing failed", error);

    return textResponse("Receipt could not be processed; retry", 500);
  }
});
