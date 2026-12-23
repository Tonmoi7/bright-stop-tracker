import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { QrCode, X } from "lucide-react";
import { useActiveTrip, useBusStudents, useMyBus, useTracker } from "@/lib/driver";
import { Avatar, Empty, PageHeader, Panel } from "@/components/app/bits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/driver/students")({
  head: () => ({
    meta: [
      { title: "Students – Driver | Bright Stop Tracker" },
      { name: "description", content: "Scan QR codes and mark boarding." },
    ],
  }),
  component: Students,
});

function Scanner({ onScan, onClose }: { onScan: (t: string) => void; onClose: () => void }) {
  const ref = useRef<{ stop: () => Promise<void> } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let done = false;
    import("html5-qrcode").then(({ Html5Qrcode }) => {
      const s = new Html5Qrcode("qr-reader");
      ref.current = s;
      s.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: 220 },
        (text) => {
          if (done) return;
          done = true;
          onScan(text);
        },
        () => {},
      ).catch((e: Error) => setErr(e.message ?? "Camera unavailable"));
    });
    return () => {
      ref.current?.stop().catch(() => {});
    };
  }, [onScan]);
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/95 p-4">
      <div id="qr-reader" className="w-full max-w-sm overflow-hidden rounded-2xl" />
      {err && (
        <p className="mt-3 text-sm text-destructive">{err}. Use manual verification instead.</p>
      )}
      <Button variant="outline" className="mt-4" onClick={onClose}>
        <X />
        Close
      </Button>
    </div>
  );
}

function Students() {
  const bus = useMyBus().data;
  const trip = useActiveTrip(bus?.id).data;
  const { data } = useBusStudents(bus?.id, trip?.id);
  const t = useTracker();
  const [scan, setScan] = useState<null | "boarded" | "dropped">(null);
  if (!bus) return <Empty>No bus assigned.</Empty>;
  return (
    <div>
      <PageHeader
        title="Students"
        subtitle={trip ? "Scan or tap to verify boarding" : "Start a trip to record boarding"}
      />
      <div className="mb-4 grid grid-cols-2 gap-2">
        <Button
          size="lg"
          className="h-12 rounded-xl"
          disabled={!trip}
          onClick={() => setScan("boarded")}
        >
          <QrCode />
          Scan boarding
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="h-12 rounded-xl"
          disabled={!trip}
          onClick={() => setScan("dropped")}
        >
          <QrCode />
          Scan drop-off
        </Button>
      </div>
      <div className="space-y-2">
        {data?.map((s) => (
          <Panel key={s.id} className="p-3 sm:p-3">
            <div className="flex items-center gap-3">
              <Avatar name={s.full_name} path={s.photo_path} className="size-10 text-sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{s.full_name}</div>
                <div className="text-xs text-muted-foreground">
                  {s.student_code} · {s.pickup?.name}
                </div>
              </div>
              {s.state && (
                <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold capitalize text-primary">
                  {s.state}
                </span>
              )}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={!trip}
                onClick={() => t.board({ student_id: s.id, event: "boarded", method: "manual" })}
              >
                Boarded
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!trip}
                onClick={() => t.board({ student_id: s.id, event: "dropped", method: "manual" })}
              >
                Dropped
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                disabled={!trip}
                onClick={() => t.board({ student_id: s.id, event: "absent", method: "manual" })}
              >
                Absent
              </Button>
            </div>
          </Panel>
        ))}
      </div>
      {scan && (
        <Scanner
          onClose={() => setScan(null)}
          onScan={(text) => {
            const ev = scan;
            setScan(null);
            t.board({ qr: text, event: ev, method: "qr" });
          }}
        />
      )}
    </div>
  );
}
