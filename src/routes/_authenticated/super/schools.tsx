import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { callAdminMembers } from "@/lib/edge-functions";
import { PLANS } from "@/lib/status";
import { PageHeader, Panel } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/super/schools")({
  head: () => ({
    meta: [
      { title: "Schools – Super Admin" },
      { name: "description", content: "Register and manage schools." },
    ],
  }),
  component: Schools,
});

const sel = "rounded-md border bg-background px-2 py-2 text-sm";

function Schools() {
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: ["all-schools"],
    queryFn: async () =>
      (await supabase.from("schools").select("*").order("created_at")).data ?? [],
  });

  const [name, setName] = useState("");

  const refresh = () => qc.invalidateQueries({ queryKey: ["all-schools"] });

  async function create() {
    if (!name) return;

    const { error } = await supabase.from("schools").insert({ name });

    if (error) return void toast.error(error.message);

    setName("");
    refresh();
  }

  async function update(
    id: string,
    patch: { plan?: string; billing_cycle?: string; status?: string },
  ) {
    const { error } = await supabase.from("schools").update(patch).eq("id", id);

    if (error) toast.error(error.message);

    refresh();
  }

  async function addAdmin(id: string) {
    const email = prompt("School admin email (must have an account):");

    if (!email) return;

    try {
      await callAdminMembers<{ userId: string }>("addSchoolMember", {
        schoolId: id,
        email,
        role: "school_admin",
      });

      toast.success("School admin added");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div>
      <PageHeader title="Schools" subtitle="New schools start on a 30-day free trial." />

      <Panel className="mb-4 flex gap-2">
        <Input
          placeholder="New school name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <Button onClick={create}>
          <Plus />
          Register
        </Button>
      </Panel>

      <div className="space-y-2">
        {data?.map((s) => (
          <Panel key={s.id} className="flex flex-wrap items-center gap-2">
            <div className="min-w-48 flex-1">
              <div className="font-semibold">{s.name}</div>

              <div className="text-xs text-muted-foreground">
                {s.address ?? "No address"}
                {s.is_demo && " · demo"}
              </div>
            </div>

            <select
              className={sel}
              value={s.plan}
              onChange={(e) => update(s.id, { plan: e.target.value })}
            >
              {PLANS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              className={sel}
              value={s.billing_cycle}
              onChange={(e) => update(s.id, { billing_cycle: e.target.value })}
            >
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
            </select>

            <select
              className={sel}
              value={s.status}
              onChange={(e) => update(s.id, { status: e.target.value })}
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>

            <Button size="sm" variant="outline" onClick={() => addAdmin(s.id)}>
              <UserPlus />
              Admin
            </Button>
          </Panel>
        ))}
      </div>
    </div>
  );
}
