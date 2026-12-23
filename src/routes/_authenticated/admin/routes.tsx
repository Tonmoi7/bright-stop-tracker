import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowDown, ArrowUp, MousePointerClick, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { useRoutes, useSchool, useSchoolId } from "@/lib/admin";
import { optimizeOrder, pathLengthM, type LatLng } from "@/lib/geo";
import { BusMap } from "@/components/app/BusMap";
import { PageHeader, Panel } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/admin/routes")({
  head: () => ({
    meta: [
      { title: "Routes – School Admin" },
      { name: "description", content: "Design bus routes and stops on the map." },
    ],
  }),
  component: Routes,
});

function Routes() {
  const sid = useSchoolId();
  const school = useSchool().data;
  const qc = useQueryClient();
  const routes = useRoutes(sid).data ?? [];
  const [active, setActive] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const route = routes.find((r) => r.id === active) ?? routes[0];
  const refresh = () => qc.invalidateQueries({ queryKey: ["routes"] });

  async function createRoute() {
    if (!newName) return;
    const { data, error } = await supabase
      .from("routes")
      .insert({ name: newName, school_id: sid! })
      .select()
      .single();
    if (error) return void toast.error(error.message);
    setNewName("");
    setActive(data.id);
    refresh();
  }
  async function addStop(p: LatLng) {
    if (!adding || !route) return;
    const name = prompt("Stop name:");
    if (!name) return;
    await supabase
      .from("stops")
      .insert({ route_id: route.id, name, lat: p.lat, lng: p.lng, seq: route.stops.length + 1 });
    refresh();
  }
  async function reorder(ids: string[]) {
    await Promise.all(
      ids.map((id, i) =>
        supabase
          .from("stops")
          .update({ seq: i + 1 })
          .eq("id", id),
      ),
    );
    refresh();
  }
  async function calc() {
    if (!route || !school) return;
    const km = (pathLengthM([...route.stops, school]) / 1000) * 1.3;
    await supabase
      .from("routes")
      .update({ distance_km: Number(km.toFixed(2)) })
      .eq("id", route.id);
    toast.success(`Approx. road distance ${km.toFixed(1)} km`);
    refresh();
  }
  async function optimize() {
    if (!route || !school) return;
    const ordered = optimizeOrder(route.stops, school);
    await reorder(ordered.map((s) => s.id));
    toast.success("Stops reordered for shortest path");
  }

  return (
    <div>
      <PageHeader title="Routes" subtitle="Click the map to add stops in order." />
      <div className="mb-4 flex flex-wrap gap-2">
        {routes.map((r) => (
          <Button
            key={r.id}
            variant={r.id === route?.id ? "default" : "outline"}
            onClick={() => setActive(r.id)}
          >
            {r.name}
          </Button>
        ))}
        <div className="flex gap-2">
          <Input
            placeholder="New route name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Button variant="outline" onClick={createRoute}>
            <Plus />
          </Button>
        </div>
      </div>
      {route && (
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <BusMap
              className="h-[28rem]"
              stops={route.stops}
              school={school ? { lat: school.lat, lng: school.lng, name: school.name } : null}
              onMapClick={addStop}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <Button variant={adding ? "default" : "outline"} onClick={() => setAdding(!adding)}>
                <MousePointerClick />
                {adding ? "Click map to add stop" : "Add stops"}
              </Button>
              <Button variant="outline" onClick={calc}>
                Calculate distance
              </Button>
              <Button variant="outline" onClick={optimize}>
                <Sparkles />
                Optimize order
              </Button>
            </div>
          </div>
          <Panel className="space-y-2">
            <div className="font-semibold">
              {route.name} · {route.distance_km} km
            </div>
            {route.stops.map((s, i) => (
              <div key={s.id} className="rounded-xl bg-muted p-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                    {s.seq}
                  </span>
                  <span className="flex-1 text-sm font-medium">{s.name}</span>
                  <button
                    aria-label="Up"
                    disabled={i === 0}
                    onClick={() => {
                      const ids = route.stops.map((x) => x.id);
                      [ids[i - 1], ids[i]] = [ids[i]!, ids[i - 1]!];
                      reorder(ids);
                    }}
                  >
                    <ArrowUp className="size-4" />
                  </button>
                  <button
                    aria-label="Down"
                    disabled={i === route.stops.length - 1}
                    onClick={() => {
                      const ids = route.stops.map((x) => x.id);
                      [ids[i + 1], ids[i]] = [ids[i]!, ids[i + 1]!];
                      reorder(ids);
                    }}
                  >
                    <ArrowDown className="size-4" />
                  </button>
                  <button
                    aria-label="Delete"
                    className="text-destructive"
                    onClick={async () => {
                      await supabase.from("stops").delete().eq("id", s.id);
                      refresh();
                    }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Input
                    type="time"
                    defaultValue={s.morning_time ?? ""}
                    onBlur={(e) =>
                      supabase
                        .from("stops")
                        .update({ morning_time: e.target.value || null })
                        .eq("id", s.id)
                        .then(refresh)
                    }
                  />
                  <Input
                    type="time"
                    defaultValue={s.afternoon_time ?? ""}
                    onBlur={(e) =>
                      supabase
                        .from("stops")
                        .update({ afternoon_time: e.target.value || null })
                        .eq("id", s.id)
                        .then(refresh)
                    }
                  />
                </div>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Times: morning pickup · afternoon drop. Assign students to stops from the Students
              page.
            </p>
          </Panel>
        </div>
      )}
    </div>
  );
}
