import { useMe, schoolIdFor } from "@/lib/session";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase-client";

export function useSchoolId(): string | null {
  const { data: me } = useMe();
  return (
    schoolIdFor(me, "school_admin") ??
    (me?.roles.some((r) => r.role === "super_admin")
      ? "11111111-1111-1111-1111-111111111111"
      : null)
  );
}

export function useSchool() {
  const id = useSchoolId();
  return useQuery({
    queryKey: ["school", id],
    enabled: !!id,
    queryFn: async () => (await supabase.from("schools").select("*").eq("id", id!).single()).data,
  });
}

export function useRoutes(schoolId: string | null) {
  return useQuery({
    queryKey: ["routes", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const { data } = await supabase
        .from("routes")
        .select("*, stops(*)")
        .eq("school_id", schoolId!)
        .order("name");
      data?.forEach((r) => r.stops.sort((a, b) => a.seq - b.seq));
      return data ?? [];
    },
  });
}

export function useBuses(schoolId: string | null) {
  return useQuery({
    queryKey: ["buses", schoolId],
    enabled: !!schoolId,
    queryFn: async () =>
      (
        await supabase
          .from("buses")
          .select("*, route:routes(name)")
          .eq("school_id", schoolId!)
          .order("bus_number")
      ).data ?? [],
  });
}

export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]!);
  const csv = [
    keys.join(","),
    ...rows.map((r) => keys.map((k) => JSON.stringify(r[k] ?? "")).join(",")),
  ].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = name;
  a.click();
}
