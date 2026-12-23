import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { useSchool, useSchoolId } from "@/lib/admin";
import { PLANS, planPrice } from "@/lib/status";
import { PageHeader, Panel } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WhatsappSetup } from "@/components/app/WhatsappControls";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({
    meta: [
      { title: "Settings – School Admin" },
      { name: "description", content: "School profile, branding, plan and announcements." },
    ],
  }),
  component: Settings,
});

function Settings() {
  const sid = useSchoolId();
  const school = useSchool().data;
  const qc = useQueryClient();
  const [ann, setAnn] = useState({ title: "", body: "" });
  if (!school) return null;

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const { error } = await supabase
      .from("schools")
      .update({
        name: String(fd.get("name")),
        phone: String(fd.get("phone")),
        email: String(fd.get("email")),
        address: String(fd.get("address")),
        brand_color: String(fd.get("brand")),
        lat: Number(fd.get("lat")),
        lng: Number(fd.get("lng")),
        geofence_m: Number(fd.get("geo")),
      })
      .eq("id", sid!);
    if (error) return void toast.error(error.message);
    toast.success("Saved");
    qc.invalidateQueries({ queryKey: ["school"] });
  }
  async function post() {
    if (!ann.title) return;
    const { error } = await supabase.from("announcements").insert({ ...ann, school_id: sid! });
    if (error) return void toast.error(error.message);
    toast.success("Announcement sent to all parents");
    setAnn({ title: "", body: "" });
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <PageHeader title="Settings" />
      </div>
      <Panel>
        <h3 className="mb-3 font-semibold">School profile & branding</h3>
        <form onSubmit={save} className="grid gap-2 sm:grid-cols-2">
          <Input
            name="name"
            defaultValue={school.name}
            placeholder="Name"
            className="sm:col-span-2"
          />
          <Input name="phone" defaultValue={school.phone ?? ""} placeholder="Transport phone" />
          <Input name="email" defaultValue={school.email ?? ""} placeholder="Email" />
          <Input
            name="address"
            defaultValue={school.address ?? ""}
            placeholder="Address"
            className="sm:col-span-2"
          />
          <Input name="lat" defaultValue={school.lat} placeholder="Latitude" />
          <Input name="lng" defaultValue={school.lng} placeholder="Longitude" />
          <label className="text-xs text-muted-foreground">
            Geofence radius (m)
            <Input name="geo" type="number" defaultValue={school.geofence_m} />
          </label>
          <label className="text-xs text-muted-foreground">
            Brand colour
            <Input name="brand" type="color" defaultValue={school.brand_color ?? "#1d4ed8"} />
          </label>
          <Button type="submit" className="sm:col-span-2">
            Save
          </Button>
        </form>
      </Panel>
      <Panel className="space-y-3">
        <h3 className="font-semibold">Subscription</h3>
        <div className="rounded-xl bg-primary-soft p-3 text-sm">
          <span className="font-semibold capitalize text-primary">{school.plan}</span> · billed{" "}
          {school.billing_cycle}
          {school.trial_ends_at &&
            school.plan === "trial" &&
            ` · trial ends ${new Date(school.trial_ends_at).toLocaleDateString("en-IN")}`}
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          {PLANS.filter((p) => p.perStudent).map((p) => (
            <div key={p.id} className="rounded-xl border p-2">
              <div className="font-semibold">{p.name}</div>
              <div className="text-xs text-muted-foreground">
                ₹{planPrice(p.id, 500, "monthly").toLocaleString("en-IN")}/mo for 500 students
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Contact the platform team to change plans. Online payment setup is on hold. The standard
          rate is ₹25 per student per month.
        </p>
      </Panel>
      <WhatsappSetup />
      <Panel className="space-y-2 lg:col-span-2">
        <h3 className="font-semibold">Send announcement to parents</h3>
        <Input
          placeholder="Title"
          value={ann.title}
          onChange={(e) => setAnn({ ...ann, title: e.target.value })}
        />
        <Textarea
          placeholder="Message"
          value={ann.body}
          onChange={(e) => setAnn({ ...ann, body: e.target.value })}
        />
        <Button onClick={post}>Send</Button>
      </Panel>
    </div>
  );
}
