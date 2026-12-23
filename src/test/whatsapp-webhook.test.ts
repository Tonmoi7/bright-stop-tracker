import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  readWebhookBody,
  verifyMetaWebhookSignature,
  verifyWebhookToken,
  WebhookPayloadTooLargeError,
  webhookDeliveryId,
  whatsappWebhookEvent,
  whatsappWebhookEvents,
} from "@/lib/whatsapp-webhook.server";

describe("WhatsApp webhook verification", () => {
  it("verifies Meta signatures over the raw request body", () => {
    const body = Buffer.from('{"entry":[]}');
    const digest = createHmac("sha256", "app-secret").update(body).digest("hex");

    expect(verifyMetaWebhookSignature(body, `sha256=${digest}`, "app-secret")).toBe(true);
    expect(verifyMetaWebhookSignature(body, `sha256=${digest}`, "wrong-secret")).toBe(false);
    expect(verifyMetaWebhookSignature(body, "invalid", "app-secret")).toBe(false);
  });

  it("compares webhook verification tokens without accepting missing values", () => {
    expect(verifyWebhookToken("verify-token", "verify-token")).toBe(true);
    expect(verifyWebhookToken("verify-token", "wrong-token")).toBe(false);
    expect(verifyWebhookToken("verify-token", null)).toBe(false);
  });

  it("bounds request body size and derives a stable delivery id", async () => {
    const body = Buffer.from("body");
    const request = new Request("https://example.test/webhook", { method: "POST", body });

    await expect(readWebhookBody(request, 3)).rejects.toBeInstanceOf(WebhookPayloadTooLargeError);
    expect(webhookDeliveryId(body)).toBe(webhookDeliveryId(Buffer.from("body")));
    expect(webhookDeliveryId(body)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("classifies supported callbacks and marks unrelated callbacks for durable receipt", () => {
    expect(
      whatsappWebhookEvent({
        entry: [{ changes: [{ field: "messages", value: { statuses: [] } }] }],
      }),
    ).toBe("whatsapp.status");
    expect(
      whatsappWebhookEvent({
        entry: [{ changes: [{ field: "message_template_status_update", value: {} }] }],
      }),
    ).toBe("whatsapp.template_status");
    expect(
      whatsappWebhookEvent({
        entry: [{ changes: [{ field: "messages", value: { messages: [] } }] }],
      }),
    ).toBe("whatsapp.ignored");
    expect(whatsappWebhookEvent({ object: "unknown" })).toBe("whatsapp.ignored");
  });

  it("splits each callback change for inbox processing with stable distinct delivery ids", () => {
    const payload = {
      entry: [
        {
          id: "account",
          changes: [
            { field: "messages", value: { statuses: [] } },
            { field: "account_update", value: { event: "ACCOUNT_RECONNECTED" } },
          ],
        },
      ],
    };
    const events = whatsappWebhookEvents(payload);

    expect(events.map(({ event }) => event)).toEqual([
      "whatsapp.status",
      "whatsapp.account_update",
    ]);
    expect(events.map(({ payload: item }) => (item["entry"] as unknown[]).length)).toEqual([1, 1]);

    const body = Buffer.from(JSON.stringify(payload));
    expect(webhookDeliveryId(body, 0)).toBe(webhookDeliveryId(body));
    expect(webhookDeliveryId(body, 1)).not.toBe(webhookDeliveryId(body, 0));
    expect(webhookDeliveryId(body, 1)).toBe(webhookDeliveryId(body, 1));
  });
});
