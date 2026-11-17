import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Role = "school_admin" | "driver" | "parent";

async function findUserId(email: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const target = email.trim().toLowerCase();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const hit = data.users.find((u) => u.email?.toLowerCase() === target);
    if (hit) return hit.id;
    if (data.users.length < 200) break;
  }
  return null;
}

/** School admin (or super admin) grants a role in their school to an existing account, by email. */
export const addSchoolMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { schoolId: string; email: string; role: Role }) => {
    if (!/^\S+@\S+\.\S+$/.test(d.email)) throw new Error("Enter a valid email");
    if (!["school_admin", "driver", "parent"].includes(d.role)) throw new Error("Invalid role");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("is_school_admin", { _user_id: context.userId, _school_id: data.schoolId });
    if (!ok) throw new Error("Forbidden");
    const uid = await findUserId(data.email);
    if (!uid) throw new Error("No account with that email yet. Ask them to sign up first, then try again.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("user_roles").upsert({ user_id: uid, role: data.role, school_id: data.schoolId }, { onConflict: "user_id,role,school_id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, school_id: data.schoolId, action: `member.add.${data.role}`, entity: "user", entity_id: uid });
    return { userId: uid };
  });

/** Link a parent/guardian account to a student. */
export const linkGuardian = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { studentId: string; email: string; relation: string }) => {
    if (!/^\S+@\S+\.\S+$/.test(d.email)) throw new Error("Enter a valid email");
    return { ...d, relation: d.relation.slice(0, 40) || "Parent" };
  })
  .handler(async ({ data, context }) => {
    const { data: st } = await context.supabase.from("students").select("id, school_id").eq("id", data.studentId).maybeSingle();
    if (!st) throw new Error("Student not found");
    const { data: ok } = await context.supabase.rpc("is_school_admin", { _user_id: context.userId, _school_id: st.school_id });
    if (!ok) throw new Error("Forbidden");
    const uid = await findUserId(data.email);
    if (!uid) throw new Error("No account with that email yet. Ask the parent to sign up first.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("user_roles").upsert({ user_id: uid, role: "parent", school_id: st.school_id }, { onConflict: "user_id,role,school_id", ignoreDuplicates: true });
    const { error } = await supabaseAdmin.from("student_guardians").upsert({ student_id: st.id, parent_id: uid, relation: data.relation }, { onConflict: "student_id,parent_id" });
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, school_id: st.school_id, action: "guardian.link", entity: "student", entity_id: st.id });
    return { ok: true };
  });

/** People in a school with their roles + profile (admin view). */
export const listSchoolMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { schoolId: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("is_school_admin", { _user_id: context.userId, _school_id: data.schoolId });
    if (!ok) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id, role").eq("school_id", data.schoolId);
    const ids = [...new Set((roles ?? []).map((r) => r.user_id))];
    if (!ids.length) return [];
    const { data: profiles } = await supabaseAdmin.from("profiles").select("id, full_name, phone, licence_number, licence_expiry, avatar_url").in("id", ids);
    const emails = new Map<string, string>();
    for (const id of ids) {
      const { data: u } = await supabaseAdmin.auth.admin.getUserById(id);
      if (u.user?.email) emails.set(id, u.user.email);
    }
    return ids.map((id) => ({
      id,
      email: emails.get(id) ?? "",
      roles: (roles ?? []).filter((r) => r.user_id === id).map((r) => r.role),
      profile: profiles?.find((p) => p.id === id) ?? null,
    }));
  });

/** Admin updates a driver's licence details. */
export const updateDriverLicence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { schoolId: string; userId: string; licence: string; expiry: string | null; phone: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: ok } = await context.supabase.rpc("is_school_admin", { _user_id: context.userId, _school_id: data.schoolId });
    if (!ok) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: isDriver } = await supabaseAdmin.from("user_roles").select("id").eq("user_id", data.userId).eq("school_id", data.schoolId).eq("role", "driver").maybeSingle();
    if (!isDriver) throw new Error("Not a driver in this school");
    const { error } = await supabaseAdmin.from("profiles").update({ licence_number: data.licence, licence_expiry: data.expiry || null, phone: data.phone }).eq("id", data.userId);
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("audit_logs").insert({ actor_id: context.userId, school_id: data.schoolId, action: "driver.licence.update", entity: "user", entity_id: data.userId });
    return { ok: true };
  });
