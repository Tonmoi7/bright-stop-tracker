import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { ProfilePage } from "@/components/app/ProfilePage";
import { useMyChildren } from "@/lib/parent";
import { Panel } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/parent/profile")({
  head: () => ({
    meta: [
      { title: "Profile – Bright Stop Tracker" },
      { name: "description", content: "Your parent account details and feedback." },
    ],
  }),
  component: ParentProfile,
});

function ParentProfile() {
  const kids = useMyChildren().data;
  const [f, setF] = useState({ subject: "", message: "", kind: "feedback" });
  async function send() {
    if (!f.subject) return;
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("support_requests")
      .insert({ ...f, user_id: u.user!.id, school_id: kids?.[0]?.school_id ?? null });
    if (error) return void toast.error(error.message);
    toast.success("Sent to the school");
    setF({ subject: "", message: "", kind: "feedback" });
  }
  return (
    <div className="space-y-4">
      <ProfilePage />
      <Panel className="max-w-lg space-y-2">
        <h3 className="font-semibold">Feedback or complaint</h3>
        <select
          className="w-full rounded-md border bg-background px-2 py-2 text-sm"
          value={f.kind}
          onChange={(e) => setF({ ...f, kind: e.target.value })}
        >
          <option value="feedback">Feedback</option>
          <option value="complaint">Complaint</option>
        </select>
        <Input
          placeholder="Subject"
          value={f.subject}
          onChange={(e) => setF({ ...f, subject: e.target.value })}
        />
        <Textarea
          placeholder="Details"
          value={f.message}
          onChange={(e) => setF({ ...f, message: e.target.value })}
        />
        <Button onClick={send}>Send</Button>
      </Panel>
    </div>
  );
}
