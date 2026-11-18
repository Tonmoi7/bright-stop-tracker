import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useBuses, useSchoolId } from "@/lib/admin";
import { addSchoolMember, listSchoolMembers, updateDriverLicence } from "@/lib/admin.functions";
import { Avatar, PageHeader, Panel } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/admin/drivers")({
  head: () => ({ meta: [{ title: "Drivers – School Admin" }, { name: "description", content: "Register drivers and track licences." }] }),
  component: Drivers,
});

function Drivers() {
  const sid = useSchoolId();
  const qc = useQueryClient();
  const list = useServerFn(listSchoolMembers);
  const add = useServerFn(addSchoolMember);
  const upd = useServerFn(updateDriverLicence);
  const buses = useBuses(sid).data ?? [];
  const { data } = useQuery({ queryKey: ["members", sid], enabled: !!sid, queryFn: () => list({ data: { schoolId: sid! } }) });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"driver" | "school_admin">("driver");
  const people = data ?? [];

  async function register() {
    try {
      await add({ data: { schoolId: sid!, email, role } });
      toast.success("Added");
      setEmail("");
      qc.invalidateQueries({ queryKey: ["members"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div>
      <PageHeader title="Drivers & staff" subtitle="Add people who already have an account, by email." />
      <Panel className="mb-4 flex flex-wrap gap-2">
        <Input className="min-w-56 flex-1" placeholder="email@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <select className="rounded-md border bg-background px-2 text-sm" value={role} onChange={(e) => setRole(e.target.value as "driver")}><option value="driver">Driver</option><option value="school_admin">School admin</option></select>
        <Button onClick={register}><UserPlus />Add</Button>
      </Panel>
      <div className="grid gap-3 lg:grid-cols-2">
        {people.filter((p) => p.roles.includes("driver") || p.roles.includes("school_admin")).map((p) => {
          const exp = p.profile?.licence_expiry ? new Date(p.profile.licence_expiry) : null;
          const soon = exp && exp.getTime() - Date.now() < 30 * 86400000;
          const bus = buses.find((b) => b.driver_id === p.id);
          return (
            <Panel key={p.id} className="space-y-3">
              <div className="flex items-center gap-3">
                <Avatar name={p.profile?.full_name ?? p.email} className="size-11 text-sm" />
                <div className="flex-1"><div className="font-semibold">{p.profile?.full_name ?? p.email}</div><div className="text-xs text-muted-foreground">{p.email} · {p.roles.join(", ")}{bus && ` · ${bus.bus_number}`}</div></div>
                {soon && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-semibold text-destructive">Licence expiring</span>}
              </div>
              {p.roles.includes("driver") && (
                <form className="grid gap-2 sm:grid-cols-4" onSubmit={async (e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); try { await upd({ data: { schoolId: sid!, userId: p.id, licence: String(fd.get("l")), expiry: String(fd.get("x")) || null, phone: String(fd.get("p")) } }); toast.success("Saved"); qc.invalidateQueries({ queryKey: ["members"] }); } catch (er) { toast.error((er as Error).message); } }}>
                  <Input name="l" placeholder="Licence no." defaultValue={p.profile?.licence_number ?? ""} />
                  <Input name="x" type="date" defaultValue={p.profile?.licence_expiry ?? ""} />
                  <Input name="p" placeholder="Phone" defaultValue={p.profile?.phone ?? ""} />
                  <Button type="submit" variant="outline">Save</Button>
                </form>
              )}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
