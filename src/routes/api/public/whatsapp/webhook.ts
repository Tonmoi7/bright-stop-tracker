import { createFileRoute } from "@tanstack/react-router";
import { verifyWebhookRequest } from "@lovable.dev/webhooks-js";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";

export const Route = createFileRoute("/api/public/whatsapp/webhook")({
  server: { handlers: { POST: async ({ request }) => {
    const secret = process.env["WHATSAPP_API_KEY"];
    if (!secret) return new Response("Connection unavailable", { status: 503 });
    let payload: NonNullable<Json>;
    try {
      const verified = await verifyWebhookRequest({ req: request, secret, maxBodyBytes: 4 * 1024 * 1024 });
      payload = z.object({ entry: z.array(z.unknown()).optional() }).passthrough().parse(verified.payload) as NonNullable<Json>;
    } catch { return new Response("Invalid delivery", { status: 401 }); }
    const delivery = request.headers.get("X-Lovable-Delivery")?.trim();
    const event = request.headers.get("X-Lovable-Event")?.trim();
    if (!delivery || !event || delivery.length > 256 || event.length > 128) return new Response("Missing delivery metadata", { status: 400 });
    try {
      const { receiveWhatsapp } = await import("@/lib/whatsapp.server");
      await receiveWhatsapp(delivery, event, payload);
      return Response.json({ ok: true });
    } catch (error) {
      console.error("WhatsApp inbox processing failed", error);
      return new Response("Receipt could not be processed; retry", { status: 500 });
    }
  } } },
});
