import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export class WebhookPayloadTooLargeError extends Error {
  constructor() {
    super("Webhook payload exceeds the size limit");
    this.name = "WebhookPayloadTooLargeError";
  }
}

export async function readWebhookBody(request: Request, maxBytes: number): Promise<Buffer> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new WebhookPayloadTooLargeError();
  }

  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);

  const chunks: Buffer[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new WebhookPayloadTooLargeError();
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, size);
}

export function verifyMetaWebhookSignature(
  body: Buffer,
  signature: string | null,
  appSecret: string,
): boolean {
  if (!signature?.startsWith("sha256=")) return false;
  const received = Buffer.from(signature.slice("sha256=".length), "hex");
  if (received.length !== 32) return false;

  const expected = createHmac("sha256", appSecret).update(body).digest();
  return timingSafeEqual(expected, received);
}

export function verifyWebhookToken(expected: string, received: string | null): boolean {
  if (!received) return false;
  const expectedBytes = Buffer.from(expected);
  const receivedBytes = Buffer.from(received);
  return (
    expectedBytes.length === receivedBytes.length && timingSafeEqual(expectedBytes, receivedBytes)
  );
}

export function whatsappWebhookEvent(payload: unknown): string {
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
  if (change.field === "message_template_status_update") return "whatsapp.template_status";
  if (change.field === "account_update") return "whatsapp.account_update";
  if (
    change.field === "messages" &&
    "value" in change &&
    typeof change.value === "object" &&
    change.value !== null
  ) {
    const value = change.value;
    if ("statuses" in value && Array.isArray(value.statuses)) return "whatsapp.status";
  }
  return "whatsapp.ignored";
}

export function whatsappWebhookEvents(
  payload: unknown,
): Array<{ event: string; payload: Record<string, unknown> }> {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return [{ event: "whatsapp.ignored", payload: {} }];
  }

  const root = payload as Record<string, unknown>;
  if (!Array.isArray(root["entry"])) {
    return [{ event: "whatsapp.ignored", payload: root }];
  }

  const events: Array<{ event: string; payload: Record<string, unknown> }> = [];
  for (const entry of root["entry"]) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) continue;
    const entryRecord = entry as Record<string, unknown>;
    if (!Array.isArray(entryRecord["changes"])) continue;

    for (const change of entryRecord["changes"]) {
      const eventPayload = {
        ...root,
        entry: [{ ...entryRecord, changes: [change] }],
      };
      events.push({ event: whatsappWebhookEvent(eventPayload), payload: eventPayload });
    }
  }

  return events.length ? events : [{ event: "whatsapp.ignored", payload: root }];
}

export function webhookDeliveryId(body: Buffer, componentIndex = 0): string {
  const hash = createHash("sha256").update(body);
  // Keep the first component's existing key stable while assigning distinct IDs to additional changes.
  if (componentIndex > 0) hash.update(`\0${componentIndex}`);
  return hash.digest("hex");
}
