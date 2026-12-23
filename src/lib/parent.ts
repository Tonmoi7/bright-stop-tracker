import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase-client";

export const CHILD_SELECT =
  "*, school:schools(id,name,phone,email,address,lat,lng), bus:buses(id,bus_number,registration_number,model,driver_id,attendant_name,attendant_phone,route:routes(id,name,stops(*))), pickup:stops!students_pickup_stop_id_fkey(*), drop:stops!students_drop_stop_id_fkey(*)";

export function useMyChildren() {
  return useQuery({
    queryKey: ["my-children"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data: links } = await supabase
        .from("student_guardians")
        .select("student_id, relation")
        .eq("parent_id", u.user!.id);
      const ids = (links ?? []).map((l) => l.student_id);
      if (!ids.length) return [];
      const { data, error } = await supabase
        .from("students")
        .select(CHILD_SELECT)
        .in("id", ids)
        .order("full_name");
      if (error) throw error;
      return data ?? [];
    },
  });
}
export type Child = NonNullable<ReturnType<typeof useMyChildren>["data"]>[number];

export function useDriver(driverId: string | null | undefined) {
  return useQuery({
    queryKey: ["driver-profile", driverId],
    enabled: !!driverId,
    queryFn: async () =>
      (
        await supabase
          .from("profiles")
          .select("id, full_name, phone, avatar_url")
          .eq("id", driverId!)
          .maybeSingle()
      ).data,
  });
}

export function useBusTrip(busId: string | null | undefined, live = true) {
  return useQuery({
    queryKey: ["bus-trip", busId],
    enabled: !!busId,
    refetchInterval: live ? 4000 : false,
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const { data } = await supabase
        .from("trips")
        .select("*")
        .eq("bus_id", busId!)
        .gte("started_at", start.toISOString())
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data;
    },
  });
}

export function useTodayBoarding(studentId: string | null | undefined) {
  return useQuery({
    queryKey: ["boarding-today", studentId],
    enabled: !!studentId,
    refetchInterval: 8000,
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      return (
        (
          await supabase
            .from("boarding_events")
            .select("*")
            .eq("student_id", studentId!)
            .gte("occurred_at", start.toISOString())
            .order("occurred_at", { ascending: false })
        ).data ?? []
      );
    },
  });
}

export function boardingLabel(ev?: { event: string } | null) {
  if (!ev) return { label: "Waiting for pickup", tone: "muted" as const };
  if (ev.event === "boarded") return { label: "On the bus", tone: "success" as const };
  if (ev.event === "dropped") return { label: "Dropped off", tone: "primary" as const };
  return { label: "Marked absent", tone: "warning" as const };
}

export const ChildCtx = createContext<{
  selected: string | null;
  setSelected: (id: string) => void;
}>({ selected: null, setSelected: () => {} });
export function useSelectedChild(children: Child[] | undefined) {
  const { selected, setSelected } = useContext(ChildCtx);
  const child = children?.find((c) => c.id === selected) ?? children?.[0] ?? null;
  return { child, setSelected };
}
