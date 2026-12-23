import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Download } from "lucide-react";
import { supabase } from "@/lib/supabase-client";
import { downloadCsv, useBuses, useSchoolId } from "@/lib/admin";
import { PageHeader, Panel, Stat } from "@/components/app/bits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/reports")({
  head: () => ({
    meta: [
      { title: "Reports – School Admin" },
      { name: "description", content: "Daily and monthly transport reports." },
    ],
  }),
  component: Reports,
});

function Reports() {
  const sid = useSchoolId();
  const buses = useBuses(sid).data ?? [];
  const [range, setRange] = useState<"day" | "month">("day");
  const { data } = useQuery({
    queryKey: ["report", sid, range, buses.length],
    enabled: buses.length > 0,
    queryFn: async () => {
      const from = new Date();
      if (range === "month") from.setDate(1);
      from.setHours(0, 0, 0, 0);
      const { data: trips } = await supabase
        .from("trips")
        .select("id, bus_id, direction, status, started_at, ended_at")
        .in(
          "bus_id",
          buses.map((b) => b.id),
        )
        .gte("started_at", from.toISOString())
        .order("started_at");
      const ids = (trips ?? []).map((t) => t.id);
      const ev = ids.length
        ? ((
            await supabase
              .from("boarding_events")
              .select(
                "trip_id, event, method, occurred_at, student:students(full_name, student_code)",
              )
              .in("trip_id", ids)
          ).data ?? [])
        : [];
      const { data: fb } = await supabase
        .from("support_requests")
        .select("*")
        .eq("school_id", sid!)
        .gte("created_at", from.toISOString());
      return { trips: trips ?? [], ev, feedback: fb ?? [] };
    },
  });
  const trips = data?.trips ?? [];
  const ev = data?.ev ?? [];
  return (
    <div>
      <PageHeader
        title="Reports"
        action={
          <div className="flex gap-1 rounded-xl bg-muted p-1">
            {(["day", "month"] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${range === r ? "bg-card text-primary shadow-card" : "text-muted-foreground"}`}
              >
                {r === "day" ? "Today" : "This month"}
              </button>
            ))}
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Trips" value={trips.length} icon={<Download />} />
        <Stat
          label="Completed"
          value={trips.filter((t) => t.ended_at).length}
          icon={<Download />}
          tone="success"
        />
        <Stat
          label="Boardings"
          value={ev.filter((e) => e.event === "boarded").length}
          icon={<Download />}
          tone="success"
        />
        <Stat
          label="Absences"
          value={ev.filter((e) => e.event === "absent").length}
          icon={<Download />}
          tone="warning"
        />
      </div>
      <Panel className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-semibold">Trips</h3>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              downloadCsv(
                "trips.csv",
                trips.map((t) => ({ ...t, bus: buses.find((b) => b.id === t.bus_id)?.bus_number })),
              )
            }
          >
            <Download />
            CSV
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1">Bus</th>
                <th>Direction</th>
                <th>Start</th>
                <th>End</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {trips.map((t) => (
                <tr key={t.id} className="border-t">
                  <td className="py-1.5">{buses.find((b) => b.id === t.bus_id)?.bus_number}</td>
                  <td>{t.direction}</td>
                  <td>{new Date(t.started_at).toLocaleString("en-IN")}</td>
                  <td>{t.ended_at ? new Date(t.ended_at).toLocaleTimeString("en-IN") : "—"}</td>
                  <td>{t.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-semibold">Boarding log</h3>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              downloadCsv(
                "boarding.csv",
                ev.map((e) => ({
                  student: e.student?.full_name,
                  id: e.student?.student_code,
                  event: e.event,
                  method: e.method,
                  at: e.occurred_at,
                })),
              )
            }
          >
            <Download />
            CSV
          </Button>
        </div>
        <ul className="max-h-80 space-y-1 overflow-y-auto text-sm">
          {ev.map((e, i) => (
            <li key={i} className="flex justify-between border-b py-1">
              <span>
                {e.student?.full_name} — {e.event} ({e.method})
              </span>
              <span className="text-muted-foreground">
                {new Date(e.occurred_at).toLocaleString("en-IN")}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel className="mt-4">
        <h3 className="mb-2 font-semibold">Parent feedback & complaints</h3>
        {data?.feedback.length === 0 && (
          <p className="text-sm text-muted-foreground">None in this period.</p>
        )}
        {data?.feedback.map((f) => (
          <div key={f.id} className="border-b py-2 text-sm">
            <span className="font-medium">{f.subject}</span>{" "}
            <span className="text-xs text-muted-foreground">
              · {f.kind} · {f.status}
            </span>
            <p className="text-muted-foreground">{f.message}</p>
          </div>
        ))}
      </Panel>
    </div>
  );
}
