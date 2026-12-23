import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Plus, QrCode, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { useBuses, useRoutes, useSchoolId } from "@/lib/admin";
import { callAdminMembers } from "@/lib/edge-functions";
import { Avatar, PageHeader, Panel } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/admin/students")({
  head: () => ({
    meta: [
      { title: "Students – School Admin" },
      { name: "description", content: "Manage student transport records." },
    ],
  }),
  component: Students,
});

const sel = "w-full rounded-md border bg-background px-2 py-2 text-sm";

function Students() {
  const sid = useSchoolId();
  const qc = useQueryClient();
  const buses = useBuses(sid).data ?? [];
  const stops = (useRoutes(sid).data ?? []).flatMap((r) => r.stops);

  const { data } = useQuery({
    queryKey: ["students", sid],
    enabled: !!sid,
    queryFn: async () =>
      (
        await supabase
          .from("students")
          .select("*, student_guardians(id, relation)")
          .eq("school_id", sid!)
          .order("full_name")
      ).data ?? [],
  });

  const [q, setQ] = useState("");
  const [form, setForm] = useState({
    full_name: "",
    student_code: "",
    class_name: "",
    section: "",
  });
  const [qr, setQr] = useState<{ name: string; token: string } | null>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: ["students"] });

  async function add() {
    if (!form.full_name || !form.student_code)
      return void toast.error("Name and student ID required");

    const { error } = await supabase.from("students").insert({ ...form, school_id: sid! });

    if (error) return void toast.error(error.message);

    setForm({ full_name: "", student_code: "", class_name: "", section: "" });
    refresh();
  }

  async function update(
    id: string,
    patch: {
      bus_id?: string | null;
      pickup_stop_id?: string | null;
      drop_stop_id?: string | null;
      photo_path?: string;
    },
  ) {
    const { error } = await supabase.from("students").update(patch).eq("id", id);
    if (error) toast.error(error.message);
    refresh();
  }

  async function remove(id: string) {
    if (!confirm("Delete this student record?")) return;
    await supabase.from("students").delete().eq("id", id);
    refresh();
  }

  async function upload(id: string, f: File) {
    const path = `${sid}/students/${id}-${Date.now()}.${f.name.split(".").pop()}`;
    const { error } = await supabase.storage.from("photos").upload(path, f);

    if (error) return void toast.error(error.message);

    update(id, { photo_path: path });
  }

  async function addGuardian(id: string) {
    const email = prompt("Parent/guardian email (they must have signed up):");
    if (!email) return;

    const relation = prompt("Relation (e.g. Mother, Father, Guardian):") ?? "Parent";

    try {
      await callAdminMembers<{ ok: boolean }>("linkGuardian", {
        studentId: id,
        email,
        relation,
      });

      toast.success("Guardian linked");
      refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const list = (data ?? []).filter((s) =>
    (s.full_name + s.student_code).toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div>
      <PageHeader title="Students" subtitle={`${data?.length ?? 0} students`} />

      <Panel className="mb-4 grid gap-2 sm:grid-cols-5">
        <Input
          placeholder="Full name"
          value={form.full_name}
          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
        />
        <Input
          placeholder="Student ID"
          value={form.student_code}
          onChange={(e) => setForm({ ...form, student_code: e.target.value })}
        />
        <Input
          placeholder="Class"
          value={form.class_name}
          onChange={(e) => setForm({ ...form, class_name: e.target.value })}
        />
        <Input
          placeholder="Section"
          value={form.section}
          onChange={(e) => setForm({ ...form, section: e.target.value })}
        />
        <Button onClick={add}>
          <Plus />
          Add student
        </Button>
      </Panel>

      <Input
        className="mb-3"
        placeholder="Search students…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <div className="space-y-2">
        {list.map((s) => (
          <Panel key={s.id} className="p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer" title="Upload photo">
                <Avatar name={s.full_name} path={s.photo_path} className="size-11 text-sm" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && upload(s.id, e.target.files[0])}
                />
              </label>

              <div className="min-w-40 flex-1">
                <div className="font-semibold">{s.full_name}</div>
                <div className="text-xs text-muted-foreground">
                  {s.student_code} · Class {s.class_name}-{s.section} · {s.student_guardians.length}{" "}
                  guardian(s)
                </div>
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={() => setQr({ name: s.full_name, token: s.qr_token })}
              >
                <QrCode />
                QR
              </Button>

              <Button size="sm" variant="outline" onClick={() => addGuardian(s.id)}>
                <UserPlus />
                Guardian
              </Button>

              <Button
                size="icon"
                variant="ghost"
                className="text-destructive"
                onClick={() => remove(s.id)}
                aria-label="Delete"
              >
                <Trash2 />
              </Button>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <select
                className={sel}
                value={s.bus_id ?? ""}
                onChange={(e) => update(s.id, { bus_id: e.target.value || null })}
              >
                <option value="">No bus</option>
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bus_number}
                  </option>
                ))}
              </select>

              <select
                className={sel}
                value={s.pickup_stop_id ?? ""}
                onChange={(e) => update(s.id, { pickup_stop_id: e.target.value || null })}
              >
                <option value="">Pickup stop</option>
                {stops.map((x) => (
                  <option key={x.id} value={x.id}>
                    Pickup: {x.name}
                  </option>
                ))}
              </select>

              <select
                className={sel}
                value={s.drop_stop_id ?? ""}
                onChange={(e) => update(s.id, { drop_stop_id: e.target.value || null })}
              >
                <option value="">Drop stop</option>
                {stops.map((x) => (
                  <option key={x.id} value={x.id}>
                    Drop: {x.name}
                  </option>
                ))}
              </select>
            </div>
          </Panel>
        ))}
      </div>

      <Dialog open={!!qr} onOpenChange={(o) => !o && setQr(null)}>
        <DialogContent className="max-w-xs text-center">
          <DialogHeader>
            <DialogTitle>{qr?.name}</DialogTitle>
          </DialogHeader>

          {qr && (
            <div className="mx-auto rounded-xl bg-card p-3">
              <QRCodeSVG value={qr.token} size={200} />
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            Print on the student ID card. Drivers scan it at boarding.
          </p>

          <Button variant="outline" onClick={() => window.print()}>
            Print
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
