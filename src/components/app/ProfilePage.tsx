import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { useMe } from "@/lib/session";
import { PageHeader, Panel } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WhatsappPreferences } from "./WhatsappControls";
import { Switch } from "@/components/ui/switch";

export function ProfilePage({ showConsent = false }: { showConsent?: boolean }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    setName(me?.profile?.full_name ?? "");
    setPhone(me?.profile?.phone ?? "");
    setConsent(!!me?.profile?.location_consent);
  }, [me?.profile]);
  async function save() {
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: name, phone, location_consent: consent })
      .eq("id", me!.user.id);
    if (error) return void toast.error(error.message);
    toast.success("Profile saved");
    qc.invalidateQueries({ queryKey: ["me"] });
  }
  return (
    <div className="max-w-lg">
      <PageHeader title="Profile" subtitle={me?.user.email} />
      <Panel className="space-y-4">
        <div className="space-y-1.5">
          <Label>Full name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Mobile number (for SMS / WhatsApp alerts)</Label>
          <Input
            value={phone}
            placeholder="+91 98xxxxxxxx"
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        {showConsent && (
          <div className="flex items-start justify-between gap-4 rounded-xl bg-muted p-3">
            <div>
              <div className="text-sm font-medium">Share location during trips</div>
              <p className="text-xs text-muted-foreground">
                GPS is shared only while a school trip is active and stops automatically when the
                trip ends.
              </p>
            </div>
            <Switch checked={consent} onCheckedChange={setConsent} />
          </div>
        )}
        <Button onClick={save}>Save</Button>
      </Panel>
      {me?.roles.some((r) => r.role === "parent") && <WhatsappPreferences />}
      {me?.profile?.licence_number && (
        <Panel className="mt-4 text-sm">
          <div className="font-semibold">Driving licence</div>
          <div className="text-muted-foreground">
            {me.profile.licence_number} · expires {me.profile.licence_expiry}
          </div>
        </Panel>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        Your data is processed under India's Digital Personal Data Protection Act, 2023. Contact
        your school to access, correct or erase your data.
      </p>
    </div>
  );
}
