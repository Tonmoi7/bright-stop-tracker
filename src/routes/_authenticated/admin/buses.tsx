import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Trash2, Wrench } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { useBuses, useRoutes, useSchoolId } from "@/lib/admin";
import { callAdminMembers } from "@/lib/edge-functions";
import { PageHeader, Panel } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type SchoolMember = {
  id: string;
  email: string;
  roles: string[];
  profile: {
    id: string;
    full_name: string | null;
    phone: string | null;
    licence_number: string | null;
    licence_expiry: string | null;
    avatar_url: string | null;
  } | null;
};

export const Route = createFileRoute("/_authenticated/admin/buses")({
  head: () => ({
    meta: [
      { title: "Buses – School Admin" },
      { name: "description", content: "Manage buses, drivers and maintenance." },
    ],
  }),
  component: Buses,
});

const sel = "w-full rounded-md border bg-background px-2 py-2 text-sm";

function Buses() {
  const sid = useSchoolId();
  const qc = useQueryClient();
  const buses = useBuses(sid).data ?? [];
  const routes = useRoutes(sid).data ?? [];

  const drivers = (
    useQuery({
      queryKey: ["members", sid],
      enabled: !!sid,
      queryFn: () =>
        callAdminMembers<SchoolMember[]>("listSchoolMembers", {
          schoolId: sid!,
        }),
    }).data ?? []
  ).filter((m) => m.roles.includes("driver"));

  const maint =
    useQuery({
      queryKey: ["maint", sid],
      enabled: buses.length > 0,
      queryFn: async () =>
        (
          await supabase
            .from("maintenance_records")
            .select("*")
            .in(
              "bus_id",
              buses.map((b) => b.id),
            )
            .order("service_date", { ascending: false })
        ).data ?? [],
    }).data ?? [];

  const [f, setF] = useState({
    bus_number: "",
    registration_number: "",
    capacity: "40",
    model: "",
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["buses"] });

  async function add() {
    if (!f.bus_number || !f.registration_number)
      return void toast.error("Bus number and registration required");

    const { error } = await supabase
      .from("buses")
      .insert({ ...f, capacity: Number(f.capacity), school_id: sid! });

    if (error) return void toast.error(error.message);

    setF({ bus_number: "", registration_number: "", capacity: "40", model: "" });
    refresh();
  }

  async function update(
    id: string,
    patch: {
      driver_id?: string | null;
      route_id?: string | null;
      attendant_name?: string;
      attendant_phone?: string;
    },
  ) {
    const { error } = await supabase.from("buses").update(patch).eq("id", id);
    if (error) toast.error(error.message);
    refresh();
  }

  async function addMaint(busId: string) {
    const description = prompt("Maintenance done:");
    if (!description) return;

    await supabase.from("maintenance_records").insert({
      bus_id: busId,
      description,
    });

    qc.invalidateQueries({ queryKey: ["maint"] });
  }

  return (
    <div>
      <PageHeader title="Buses" subtitle={`${buses.length} buses`} />

      <Panel className="mb-4 grid gap-2 sm:grid-cols-5">
        <Input
          placeholder="Bus no. (Bus 14)"
          value={f.bus_number}
          onChange={(e) => setF({ ...f, bus_number: e.target.value })}
        />
        <Input
          placeholder="Registration"
          value={f.registration_number}
          onChange={(e) => setF({ ...f, registration_number: e.target.value })}
        />
        <Input
          placeholder="Capacity"
          type="number"
          value={f.capacity}
          onChange={(e) => setF({ ...f, capacity: e.target.value })}
        />
        <Input
          placeholder="Model"
          value={f.model}
          onChange={(e) => setF({ ...f, model: e.target.value })}
        />
        <Button onClick={add}>
          <Plus />
          Add bus
        </Button>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-2">
        {buses.map((b) => (
          <Panel key={b.id} className="space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-display text-lg font-bold">{b.bus_number}</div>
                <div className="text-xs text-muted-foreground">
                  {b.registration_number} · {b.model} · {b.capacity} seats · limit{" "}
                  {b.speed_limit_kmh} km/h
                </div>
              </div>

              <Button
                size="icon"
                variant="ghost"
                className="text-destructive"
                aria-label="Delete"
                onClick={async () => {
                  if (confirm("Delete bus?")) {
                    await supabase.from("buses").delete().eq("id", b.id);
                    refresh();
                  }
                }}
              >
                <Trash2 />
              </Button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <select
                className={sel}
                value={b.driver_id ?? ""}
                onChange={(e) => update(b.id, { driver_id: e.target.value || null })}
              >
                <option value="">No driver</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.profile?.full_name ?? d.email}
                  </option>
                ))}
              </select>

              <select
                className={sel}
                value={b.route_id ?? ""}
                onChange={(e) => update(b.id, { route_id: e.target.value || null })}
              >
                <option value="">No route</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>

              <Input
                defaultValue={b.attendant_name ?? ""}
                placeholder="Attendant name"
                onBlur={(e) => update(b.id, { attendant_name: e.target.value })}
              />

              <Input
                defaultValue={b.attendant_phone ?? ""}
                placeholder="Attendant phone"
                onBlur={(e) => update(b.id, { attendant_phone: e.target.value })}
              />
            </div>

            <div className="rounded-xl bg-muted p-3 text-sm">
              <div className="mb-1 flex items-center justify-between font-semibold">
                <span>Maintenance</span>
                <Button size="sm" variant="ghost" onClick={() => addMaint(b.id)}>
                  <Wrench />
                  Log
                </Button>
              </div>

              {maint
                .filter((m) => m.bus_id === b.id)
                .slice(0, 3)
                .map((m) => (
                  <div key={m.id} className="text-xs text-muted-foreground">
                    {m.service_date} — {m.description}
                    {m.next_due && ` · next due ${m.next_due}`}
                  </div>
                ))}
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}
