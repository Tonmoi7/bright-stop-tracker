import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const isUuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const isEmail = (value: unknown): value is string =>
  typeof value === "string" && /^\S+@\S+\.\S+$/.test(value);

const allowedRoles = ["school_admin", "driver", "parent"] as const;

type Role = (typeof allowedRoles)[number];

class HttpError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publishableKey =
      Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
      throw new Error("Supabase server configuration is incomplete");
    }

    const authorization = req.headers.get("Authorization");
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!token) {
      return json({ error: "Authentication required" }, 401);
    }

    const userClient = createClient(supabaseUrl, publishableKey, {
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
      error: authError,
    } = await userClient.auth.getUser(token);

    if (authError || !user) {
      return json({ error: "Invalid or expired session" }, 401);
    }

    // Stable non-null reference for nested functions.
    const authenticatedUser = user;

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    let body: Record<string, unknown>;

    try {
      const parsed: unknown = await req.json();

      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return json({ error: "Invalid request body" }, 400);
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return json({ error: "Invalid JSON body" }, 400);
    }

    const { action } = body;

    if (typeof action !== "string") {
      return json({ error: "Missing action" }, 400);
    }

    async function requireSchoolAdmin(schoolId: string) {
      const { data, error } = await userClient.rpc("is_school_admin", {
        _user_id: authenticatedUser.id,
        _school_id: schoolId,
      });

      if (error) throw new Error(error.message);

      if (!data) {
        throw new HttpError("Forbidden", 403);
      }
    }

    async function requireSuperAdmin() {
      const { data, error } = await userClient
        .from("user_roles")
        .select("role")
        .eq("user_id", authenticatedUser.id)
        .eq("role", "super_admin")
        .maybeSingle();

      if (error) throw new Error(error.message);

      if (!data) {
        throw new HttpError("Only Super Admin can assign School Admin roles", 403);
      }
    }

    async function findUserId(email: string): Promise<string | null> {
      const target = email.trim().toLowerCase();

      for (let page = 1; page <= 20; page++) {
        const { data, error } = await admin.auth.admin.listUsers({
          page,
          perPage: 200,
        });

        if (error) throw new Error(error.message);

        const match = data.users.find((candidate) => candidate.email?.toLowerCase() === target);

        if (match) return match.id;
        if (data.users.length < 200) break;
      }

      return null;
    }

    async function writeAudit(
      schoolId: string,
      actionName: string,
      entity: string,
      entityId: string,
    ) {
      const { error } = await admin.from("audit_logs").insert({
        actor_id: authenticatedUser.id,
        school_id: schoolId,
        action: actionName,
        entity,
        entity_id: entityId,
      });

      if (error) {
        console.error("Audit logging failed:", error.message);

        throw new Error(`Operation completed, but audit logging failed: ${error.message}`);
      }
    }

    switch (action) {
      case "addSchoolMember": {
        const { schoolId, email, role } = body;

        if (!isUuid(schoolId) || !isEmail(email)) {
          return json({ error: "Invalid school ID or email" }, 400);
        }

        if (!allowedRoles.includes(role as Role)) {
          return json({ error: "Invalid role" }, 400);
        }

        // Only Super Admin can assign the school_admin role.
        if (role === "school_admin") {
          await requireSuperAdmin();
        } else {
          await requireSchoolAdmin(schoolId);
        }

        const userId = await findUserId(email);

        if (!userId) {
          return json(
            {
              error: "No account with that email yet. Ask them to sign up first.",
            },
            404,
          );
        }

        const { error } = await admin.from("user_roles").upsert(
          {
            user_id: userId,
            role,
            school_id: schoolId,
          },
          {
            onConflict: "user_id,role,school_id",
            ignoreDuplicates: true,
          },
        );

        if (error) throw new Error(error.message);

        await writeAudit(schoolId, `member.add.${role}`, "user", userId);

        return json({ userId });
      }

      case "linkGuardian": {
        const { studentId, email, relation } = body;

        if (!isUuid(studentId) || !isEmail(email)) {
          return json({ error: "Invalid student ID or email" }, 400);
        }

        if (relation !== undefined && typeof relation !== "string") {
          return json({ error: "Invalid relation" }, 400);
        }

        const safeRelation = (relation ?? "").slice(0, 40) || "Parent";

        const { data: student, error: studentError } = await userClient
          .from("students")
          .select("id, school_id")
          .eq("id", studentId)
          .maybeSingle();

        if (studentError) throw new Error(studentError.message);

        if (!student) {
          return json({ error: "Student not found" }, 404);
        }

        await requireSchoolAdmin(student.school_id);

        const parentId = await findUserId(email);

        if (!parentId) {
          return json(
            {
              error: "No account with that email yet. Ask the parent to sign up first.",
            },
            404,
          );
        }

        const { error: roleError } = await admin.from("user_roles").upsert(
          {
            user_id: parentId,
            role: "parent",
            school_id: student.school_id,
          },
          {
            onConflict: "user_id,role,school_id",
            ignoreDuplicates: true,
          },
        );

        if (roleError) throw new Error(roleError.message);

        const { error } = await admin.from("student_guardians").upsert(
          {
            student_id: student.id,
            parent_id: parentId,
            relation: safeRelation,
          },
          { onConflict: "student_id,parent_id" },
        );

        if (error) throw new Error(error.message);

        await writeAudit(student.school_id, "guardian.link", "student", student.id);

        return json({ ok: true });
      }

      case "listSchoolMembers": {
        const { schoolId } = body;

        if (!isUuid(schoolId)) {
          return json({ error: "Invalid school ID" }, 400);
        }

        await requireSchoolAdmin(schoolId);

        const { data: roles, error: rolesError } = await admin
          .from("user_roles")
          .select("user_id, role")
          .eq("school_id", schoolId);

        if (rolesError) throw new Error(rolesError.message);

        const ids = [...new Set((roles ?? []).map((r) => r.user_id))];

        if (!ids.length) return json([]);

        const { data: profiles, error: profilesError } = await admin
          .from("profiles")
          .select("id, full_name, phone, licence_number, licence_expiry, avatar_url")
          .in("id", ids);

        if (profilesError) throw new Error(profilesError.message);

        const emails = new Map<string, string>();

        for (const id of ids) {
          const { data, error } = await admin.auth.admin.getUserById(id);

          if (error) throw new Error(error.message);

          if (data.user?.email) {
            emails.set(id, data.user.email);
          }
        }

        const members = ids.map((id) => ({
          id,
          email: emails.get(id) ?? "",
          roles: (roles ?? []).filter((r) => r.user_id === id).map((r) => r.role),
          profile: profiles?.find((p) => p.id === id) ?? null,
        }));

        return json(members);
      }

      case "updateDriverLicence": {
        const { schoolId, userId, licence, expiry, phone } = body;

        if (
          !isUuid(schoolId) ||
          !isUuid(userId) ||
          typeof licence !== "string" ||
          licence.length > 100 ||
          (expiry !== null &&
            expiry !== undefined &&
            (typeof expiry !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(expiry))) ||
          typeof phone !== "string" ||
          phone.length > 30
        ) {
          return json({ error: "Invalid driver details" }, 400);
        }

        await requireSchoolAdmin(schoolId);

        const { data: driver, error: roleError } = await admin
          .from("user_roles")
          .select("id")
          .eq("user_id", userId)
          .eq("school_id", schoolId)
          .eq("role", "driver")
          .maybeSingle();

        if (roleError) throw new Error(roleError.message);

        if (!driver) {
          return json({ error: "Not a driver in this school" }, 403);
        }

        const { error } = await admin
          .from("profiles")
          .update({
            licence_number: licence,
            licence_expiry: expiry || null,
            phone,
          })
          .eq("id", userId);

        if (error) throw new Error(error.message);

        await writeAudit(schoolId, "driver.licence.update", "user", userId);

        return json({ ok: true });
      }

      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (error) {
    if (error instanceof HttpError) {
      return json({ error: error.message }, error.status);
    }

    if (error instanceof Error) {
      console.error("admin-members:", error.message);
    } else {
      console.error("admin-members: Unexpected server error");
    }

    return json({ error: "Internal server error" }, 500);
  }
});
