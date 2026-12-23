import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

function checked<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

const templatesSchema = z.object({
  data: z.array(
    z.object({
      name: z.string(),
      language: z.string(),
      status: z.string(),
      components: z.array(
        z.object({
          type: z.string(),
          text: z.string().optional(),
        }),
      ),
    }),
  ),
});

const sendSchema = z.object({
  messages: z.array(z.object({ id: z.string().min(1) })).min(1),
});

type WhatsappApiConfig = {
  accessToken: string;
  businessAccountId: string;
  graphApiVersion: string;
  phoneNumberId: string;
};

type SchoolRole = {
  role: string;
  school_id: string | null;
};

function whatsappApiConfig(): WhatsappApiConfig {
  const accessToken = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const businessAccountId = Deno.env.get("WHATSAPP_BUSINESS_ACCOUNT_ID");
  const graphApiVersion = Deno.env.get("WHATSAPP_GRAPH_API_VERSION");
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");

  if (!accessToken || !businessAccountId || !graphApiVersion || !phoneNumberId) {
    throw new Error("WhatsApp Cloud API is not configured");
  }

  if (
    !/^\d+$/.test(businessAccountId) ||
    !/^\d+$/.test(phoneNumberId) ||
    !/^v\d+\.\d+$/.test(graphApiVersion)
  ) {
    throw new Error("WhatsApp Cloud API configuration is invalid");
  }

  return { accessToken, businessAccountId, graphApiVersion, phoneNumberId };
}

async function whatsappRequest(resource: string, body?: unknown) {
  const config = whatsappApiConfig();

  const response = await fetch(`https://graph.facebook.com/${config.graphApiVersion}/${resource}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(8000),
  });

  const responseText = await response.text();

  if (!response.ok) {
    console.error(`WhatsApp Cloud API error [${response.status}]`);
    throw new Error(`WhatsApp provider error [${response.status}]`);
  }

  try {
    return JSON.parse(responseText) as unknown;
  } catch {
    throw new Error("WhatsApp Cloud API returned an invalid response");
  }
}

async function recoverWhatsapp() {
  checked(await admin.rpc("recover_whatsapp_events"));
}

async function refreshWhatsappTemplate() {
  const config = checked(await admin.from("whatsapp_config").select("*").eq("id", true).single());

  if (!config) throw new Error("WhatsApp settings are missing");

  const api = whatsappApiConfig();

  const { data } = templatesSchema.parse(
    await whatsappRequest(`${api.businessAccountId}/message_templates?limit=100`),
  );

  const template = data.find(
    (item) => item.name === config.template_name && item.language === "en_US",
  );

  const valid =
    template?.components.length === 1 &&
    template.components[0]?.type === "BODY" &&
    template.components[0]?.text?.includes("{{1}}") &&
    !template.components[0]?.text?.includes("{{2}}");

  const status = template ? (valid ? template.status : "UNSUPPORTED_FORMAT") : "MISSING";

  checked(
    await admin
      .from("whatsapp_config")
      .update({
        template_status: status,
        enabled: status === "APPROVED" && config.account_state === "connected",
      })
      .eq("id", true),
  );

  return { status, accountState: config.account_state };
}

async function dispatchWhatsapp(scope: { schoolId?: string; userId?: string }) {
  await recoverWhatsapp();

  const config = checked(await admin.from("whatsapp_config").select("*").eq("id", true).single());

  if (!config) throw new Error("WhatsApp settings are missing");

  if (
    !config.enabled ||
    config.template_status !== "APPROVED" ||
    config.account_state !== "connected"
  ) {
    return {
      sent: 0,
      failed: 0,
      status: config.template_status,
    };
  }

  // Validate credentials before claiming queued messages.
  const api = whatsappApiConfig();

  const rows =
    checked(
      await admin.rpc("claim_whatsapp", {
        ...(scope.schoolId ? { _school_id: scope.schoolId } : {}),
        ...(scope.userId ? { _user_id: scope.userId } : {}),
      }),
    ) ?? [];

  const results = await Promise.all(
    rows.map(async (row: { id: string; recipient: string; alert_label: string }) => {
      let providerId: string;

      try {
        const response = sendSchema.parse(
          await whatsappRequest(`${api.phoneNumberId}/messages`, {
            messaging_product: "whatsapp",
            to: row.recipient,
            type: "template",
            template: {
              name: config.template_name,
              language: { code: "en_US" },
              components: [
                {
                  type: "body",
                  parameters: [{ type: "text", text: row.alert_label }],
                },
              ],
            },
          }),
        );

        providerId = response.messages[0]!.id;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown send outcome";

        // Do not blindly retry an uncertain network outcome.
        const state = message.startsWith("WhatsApp provider error") ? "failed" : "unresolved";

        checked(
          await admin
            .from("whatsapp_outbox")
            .update({ state, error: { message } })
            .eq("id", row.id),
        );

        return false;
      }

      checked(
        await admin
          .from("whatsapp_outbox")
          .update({ provider_id: providerId, state: "accepted" })
          .eq("id", row.id),
      );

      checked(
        await admin.rpc("reconcile_whatsapp", {
          _provider_id: providerId,
        }),
      );

      return true;
    }),
  );

  return {
    sent: results.filter(Boolean).length,
    failed: results.filter((result) => !result).length,
    status: config.template_status,
  };
}

async function authenticateUser(request: Request) {
  const authorization = request.headers.get("Authorization");

  if (!authorization?.startsWith("Bearer ")) {
    throw new Error("Unauthorized");
  }

  const token = authorization.slice(7).trim();

  if (!token) throw new Error("Unauthorized");

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
      headers: { Authorization: `Bearer ${token}` },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const {
    data: { user },
    error,
  } = await userClient.auth.getUser(token);

  if (error || !user) throw new Error("Unauthorized");

  return { user, userClient };
}

async function handleDispatch(userId: string, userClient: SupabaseClient, role: string) {
  // Drivers must never trigger school-wide WhatsApp dispatch.
  if (role === "driver") {
    throw new Error("Forbidden");
  }

  const allowedRoles = ["parent", "school_admin", "super_admin"];

  if (!allowedRoles.includes(role)) {
    throw new Error("Invalid role");
  }

  const { data, error } = await userClient
    .from("user_roles")
    .select("role, school_id")
    .eq("user_id", userId);

  if (error) throw new Error(error.message);

  // Explicit local type avoids Supabase's inferred never[] type.
  const roles = (data ?? []) as SchoolRole[];

  const owner = roles.some((item) => item.role === "super_admin");
  const selectedRole = roles.find((item) => item.role === role);

  if (!owner && !selectedRole) {
    throw new Error("Forbidden");
  }

  if (role === "parent") {
    return dispatchWhatsapp({ userId });
  }

  if (role === "super_admin" && owner) {
    return dispatchWhatsapp({});
  }

  if (!selectedRole?.school_id) {
    return { sent: 0, failed: 0, status: "NO_SCHOOL" };
  }

  return dispatchWhatsapp({ schoolId: selectedRole.school_id });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const { user, userClient } = await authenticateUser(request);

    const body = await request.json();
    const action = body?.action;

    if (action === "dispatchAlerts") {
      const role = z.enum(["parent", "driver", "school_admin", "super_admin"]).parse(body.role);

      const result = await handleDispatch(user.id, userClient, role);

      return jsonResponse(result);
    }

    if (action === "refreshAlertTemplate") {
      const { data, error } = await userClient
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "super_admin");

      if (error) throw new Error(error.message);
      if (!data?.length) throw new Error("Forbidden");

      return jsonResponse(await refreshWhatsappTemplate());
    }

    return jsonResponse({ error: "Unknown action" }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected server error";

    console.error("whatsapp-manager:", message);

    const status =
      message === "Unauthorized"
        ? 401
        : message === "Forbidden"
          ? 403
          : message === "Unknown action" || message.startsWith("Invalid ")
            ? 400
            : 500;

    return jsonResponse({ error: message }, status);
  }
});
