import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Building2, Bus, GraduationCap, Loader2, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { useMe, ROLE_HOME, ROLE_LABEL, type Role } from "@/lib/session";
import { Panel } from "@/components/app/bits";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({
    meta: [
      { title: "Choose your dashboard – Bright Stop Tracker" },
      { name: "description", content: "Pick the dashboard you want to open." },
    ],
  }),
  component: RolePicker,
});

const ICON: Record<Role, React.ReactNode> = {
  parent: <Users />,
  driver: <Bus />,
  school_admin: <GraduationCap />,
  super_admin: <ShieldCheck />,
};
const DESC: Record<Role, string> = {
  parent: "Track Aarav & Diya's bus live, get boarding alerts",
  driver: "Run trips, share GPS, scan student QR codes",
  school_admin: "Manage students, buses, drivers and routes",
  super_admin: "Manage schools, plans and platform activity",
};

function RolePicker() {
  const { data: me, isLoading } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<Role | null>(null);
  const has = new Set((me?.roles ?? []).map((r) => r.role as Role));

  async function joinDemo(role: Role) {
    setBusy(role);
    const { error } = await supabase.rpc("join_demo", { _role: role });
    setBusy(null);
    if (error) return void toast.error(error.message);
    await qc.invalidateQueries();
    navigate({ to: ROLE_HOME[role] });
  }

  if (isLoading)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-primary" />
      </div>
    );
  const roles: Role[] = ["parent", "driver", "school_admin", "super_admin"];

  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold">
          Hi {me?.profile?.full_name?.split(" ")[0] ?? "there"} 👋
        </h1>
        <p className="mt-1 text-muted-foreground">
          Open one of your dashboards
          {has.size < 4 ? ", or try a role in the Greenfield demo school." : "."}
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {roles.map((r) => (
            <Panel key={r} className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <div className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary [&_svg]:size-5">
                  {ICON[r]}
                </div>
                <div>
                  <div className="font-semibold">{ROLE_LABEL[r]}</div>
                  <div className="text-xs text-muted-foreground">{DESC[r]}</div>
                </div>
              </div>
              {has.has(r) ? (
                <Link
                  to={ROLE_HOME[r]}
                  className="rounded-xl bg-primary px-4 py-2.5 text-center text-sm font-semibold text-primary-foreground"
                >
                  Open dashboard
                </Link>
              ) : r === "super_admin" ? (
                <p className="rounded-xl border border-dashed px-4 py-2.5 text-center text-xs text-muted-foreground">
                  Granted by the platform owner only
                </p>
              ) : (
                <button
                  onClick={() => joinDemo(r)}
                  disabled={!!busy}
                  className="flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold text-primary hover:bg-accent"
                >
                  {busy === r && <Loader2 className="size-4 animate-spin" />}Try as demo{" "}
                  {ROLE_LABEL[r].toLowerCase()}
                </button>
              )}
            </Panel>
          ))}
        </div>
        <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
          <Building2 className="size-4" />
          Demo roles only give access to the sample Greenfield International School.
        </p>
      </div>
    </div>
  );
}
