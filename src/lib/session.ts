import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Role = "super_admin" | "school_admin" | "driver" | "parent";

export const ROLE_HOME: Record<Role, "/parent" | "/driver" | "/admin" | "/super"> = {
  parent: "/parent",
  driver: "/driver",
  school_admin: "/admin",
  super_admin: "/super",
};
export const ROLE_LABEL: Record<Role, string> = {
  parent: "Parent",
  driver: "Bus Driver",
  school_admin: "School Admin",
  super_admin: "Super Admin",
};

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const [{ data: roles }, { data: profile }] = await Promise.all([
        supabase.from("user_roles").select("role, school_id").eq("user_id", u.user.id),
        supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
      ]);
      return { user: u.user, roles: roles ?? [], profile };
    },
  });
}

export function schoolIdFor(me: ReturnType<typeof useMe>["data"], role: Role): string | null {
  return me?.roles.find((r) => r.role === role)?.school_id ?? null;
}

export async function photoUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from("photos").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
