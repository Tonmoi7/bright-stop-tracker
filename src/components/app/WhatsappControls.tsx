import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/lib/supabase-client";
import { useMe } from "@/lib/session";
import { callWhatsappManager } from "@/lib/edge-functions";

import { Panel } from "./bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function WhatsappPreferences() {
  const { data: me } = useMe();
  const qc = useQueryClient();

  const [phone, setPhone] = useState("");
  const [enabled, setEnabled] = useState(false);

  const pref = useQuery({
    queryKey: ["whatsapp-preference", me?.user.id],
    enabled: !!me,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_preferences")
        .select("*")
        .eq("user_id", me!.user.id)
        .maybeSingle();

      if (error) throw error;

      return data;
    },
  });

  useEffect(() => {
    if (pref.isSuccess) {
      setPhone(pref.data?.phone ?? "");
      setEnabled(pref.data?.enabled ?? false);
    }
  }, [pref.data, pref.isSuccess]);

  const save = useMutation({
    mutationFn: async () => {
      if (!me) throw new Error("Please sign in");

      if (!/^\+[1-9]\d{7,14}$/.test(phone.trim())) {
        throw new Error("Enter your international number, such as +91 followed by 10 digits");
      }

      const { error } = await supabase.from("whatsapp_preferences").upsert({
        user_id: me.user.id,
        phone: phone.trim(),
        enabled,
        consent_at: new Date().toISOString(),
      });

      if (error) throw error;
    },

    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ["whatsapp-preference"],
      });

      toast.success("WhatsApp preference saved");
    },

    onError: (error) => toast.error(error.message),
  });

  return (
    <Panel className="mt-4 space-y-3">
      <h2 className="font-semibold">WhatsApp transport alerts</h2>

      <p className="text-sm text-muted-foreground">
        Opt in to receive school transport updates on your own WhatsApp number. Student names and
        GPS coordinates stay inside the app.
      </p>

      <Label htmlFor="whatsapp-phone">Your WhatsApp number</Label>

      <Input
        id="whatsapp-phone"
        type="tel"
        placeholder="+91 followed by your number"
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
      />

      <div className="flex items-start justify-between gap-4">
        <Label htmlFor="whatsapp-optin" className="leading-relaxed">
          I agree to receive transport safety alerts on this number.
        </Label>

        <Switch id="whatsapp-optin" checked={enabled} onCheckedChange={setEnabled} />
      </div>

      <p className="text-xs text-muted-foreground">
        Alerts are processed only while a relevant dashboard is open. This is not a guaranteed
        emergency channel. Contact your school directly in an emergency. Demo trips do not send
        WhatsApp messages.
      </p>

      {pref.error && <p className="text-sm text-destructive">Unable to load your preference.</p>}

      <Button
        onClick={() => save.mutate()}
        disabled={save.isPending || pref.isLoading || !!pref.error}
      >
        Save WhatsApp preference
      </Button>
    </Panel>
  );
}

export function WhatsappSetup() {
  const qc = useQueryClient();

  const config = useQuery({
    queryKey: ["whatsapp-config"],

    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_config")
        .select("*")
        .eq("id", true)
        .single();

      if (error) throw error;

      return data;
    },
  });

  const check = useMutation({
    mutationFn: () =>
      callWhatsappManager<{
        status: string;
        accountState: string;
      }>("refreshAlertTemplate"),

    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ["whatsapp-config"],
      });

      toast.success("WhatsApp template status checked");
    },

    onError: () => toast.error("Could not check Meta approval. Check your WhatsApp connection."),
  });

  const messages = useQuery({
    queryKey: ["whatsapp-outbox"],

    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_outbox")
        .select("id,alert_label,state,error,created_at")
        .order("created_at", { ascending: false })
        .limit(10);

      if (error) throw error;

      return data;
    },

    refetchInterval: 10_000,
  });

  return (
    <Panel className="space-y-3">
      <h2 className="font-semibold">WhatsApp alert delivery</h2>

      <p className="text-sm">
        Meta template: <strong>{config.data?.template_status ?? "Checking…"}</strong>
      </p>

      <p className="text-sm">Account: {config.data?.account_state ?? "Checking…"}</p>

      <p className="text-xs text-muted-foreground">
        After Meta approves the transport template, check approval here to enable sending.
        Connectors → WhatsApp Business → Incoming messages must point to this project; changing it
        stops delivery to the previous project.
      </p>

      <Button variant="outline" onClick={() => check.mutate()} disabled={check.isPending}>
        {check.isPending ? "Checking approval..." : "Check Meta approval"}
      </Button>

      <p className="text-xs text-muted-foreground">
        Messages are processed only while the app is open. Accepted means WhatsApp accepted the
        request, not that the parent received it. Unresolved sends require review, not automatic
        resend.
      </p>

      {config.error && (
        <p className="text-destructive text-sm">Unable to load delivery settings.</p>
      )}

      {messages.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">No WhatsApp alerts queued yet.</p>
      )}

      {messages.error && (
        <p className="text-destructive text-sm">Unable to load recent messages.</p>
      )}

      {messages.data?.map((message) => (
        <div key={message.id} className="border-t pt-2 text-sm">
          <span>{message.alert_label}</span>

          <span className="ml-2 font-semibold capitalize">{message.state}</span>

          {message.error && (
            <p className="text-xs text-destructive">{JSON.stringify(message.error)}</p>
          )}
        </div>
      ))}
    </Panel>
  );
}
