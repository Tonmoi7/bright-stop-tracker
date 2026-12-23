import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PhoneCall, Megaphone } from "lucide-react";
import { supabase } from "@/lib/supabase-client";
import { useMe } from "@/lib/session";
import { useMyChildren, useSelectedChild } from "@/lib/parent";
import { Empty, Panel, timeAgo } from "@/components/app/bits";
import {
  ChildCard,
  ChildSelector,
  ContactCard,
  LiveMap,
  LiveMetrics,
} from "@/components/app/parent-ui";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/parent/")({
  head: () => ({
    meta: [
      { title: "Home – Parent | Bright Stop Tracker" },
      { name: "description", content: "Your child's bus, status and alerts at a glance." },
    ],
  }),
  component: ParentHome,
});

function ParentHome() {
  const { data: me } = useMe();
  const { data: kids, isLoading } = useMyChildren();
  const { child, setSelected } = useSelectedChild(kids);
  const notes = useQuery({
    queryKey: ["notifications", "recent"],
    queryFn: async () =>
      (
        await supabase
          .from("notifications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(4)
      ).data ?? [],
  }).data;
  const ann = useQuery({
    queryKey: ["announcements"],
    queryFn: async () =>
      (
        await supabase
          .from("announcements")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(2)
      ).data ?? [],
  }).data;

  if (isLoading) return null;
  if (!child)
    return (
      <Empty>
        No children are linked to your account yet. Ask your school to link you as a guardian.
      </Empty>
    );
  return (
    <div>
      <p className="text-sm text-muted-foreground">
        Good {new Date().getHours() < 12 ? "morning" : "afternoon"},
      </p>
      <h1 className="mb-4 text-2xl font-bold">{me?.profile?.full_name ?? "Parent"}</h1>
      <ChildSelector items={kids!} selectedId={child.id} onSelect={setSelected} />
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Panel className="p-0 sm:p-0">
            <LiveMap child={child} className="h-72 rounded-b-none sm:h-96" />
            <div className="p-4">
              <LiveMetrics child={child} />
              <Button asChild variant="link" className="mt-1 px-0">
                <Link to="/parent/track">Open full-screen tracking →</Link>
              </Button>
            </div>
          </Panel>
          <ChildCard child={child} />
        </div>
        <div className="space-y-4">
          <a
            href={`tel:${child.school?.phone ?? "112"}`}
            className="flex items-center justify-center gap-2 rounded-2xl bg-destructive px-4 py-4 font-semibold text-destructive-foreground shadow-card"
          >
            <PhoneCall className="size-5" />
            Emergency contact
          </a>
          <Panel>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-semibold">Recent alerts</h3>
              <Link to="/parent/notifications" className="text-xs text-primary">
                See all
              </Link>
            </div>
            <ul className="divide-y">
              {(notes ?? []).map((n) => (
                <li key={n.id} className="py-2.5">
                  <div className="text-sm font-medium">{n.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {n.body} · {timeAgo(n.created_at)}
                  </div>
                </li>
              ))}
              {notes?.length === 0 && (
                <li className="py-3 text-sm text-muted-foreground">No alerts yet.</li>
              )}
            </ul>
          </Panel>
          <ContactCard child={child} />
          {ann?.map((a) => (
            <Panel key={a.id} className="bg-primary-soft">
              <div className="flex items-center gap-2 font-semibold text-primary">
                <Megaphone className="size-4" />
                {a.title}
              </div>
              <p className="mt-1 text-sm">{a.body}</p>
            </Panel>
          ))}
        </div>
      </div>
    </div>
  );
}
