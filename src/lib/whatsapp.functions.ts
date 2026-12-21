import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const dispatchAlerts = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ role: z.enum(["parent", "driver", "school_admin", "super_admin"]) }).parse(data))
  .handler(async ({ context, data }) => {
    const roles = await context.supabase.from("user_roles").select("role,school_id").eq("user_id", context.userId);
    if (roles.error) throw new Error(roles.error.message);
    const owner = roles.data.some(r => r.role === "super_admin");
    const role = roles.data.find(r => r.role === data.role);
    if (!owner && !role) throw new Error("Forbidden");
    const { dispatchWhatsapp } = await import("./whatsapp.server");
    if (data.role === "parent") return dispatchWhatsapp({ userId: context.userId });
    if (data.role === "super_admin" && owner) return dispatchWhatsapp({});
    if (!role?.school_id) return { sent: 0, failed: 0, status: "NO_SCHOOL" };
    return dispatchWhatsapp({ schoolId: role.school_id });
  });

export const refreshAlertTemplate = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).in("role", ["super_admin", "school_admin"]);
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error("Forbidden");
    const { refreshWhatsappTemplate } = await import("./whatsapp.server");
    return refreshWhatsappTemplate();
  });
