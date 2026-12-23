import { Link, useNavigate, type LinkProps } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Bus, LogOut, Repeat, ShieldAlert } from "lucide-react";
import { supabase } from "@/lib/supabase-client";
import { useMe, ROLE_LABEL, type Role } from "@/lib/session";
import { useWhatsappDispatch } from "@/lib/whatsapp";
import { Button } from "@/components/ui/button";

export type NavItem = {
  to: NonNullable<LinkProps["to"]>;
  label: string;
  icon: ReactNode;
  exact?: boolean;
};

export function AppShell({
  role,
  nav,
  children,
}: {
  role: Role;
  nav: NavItem[];
  children: ReactNode;
}) {
  const { data: me, isLoading } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();

  // Only parents, school admins and super admins can trigger dispatch.
  const canDispatchWhatsapp =
    role !== "driver" && !!me?.roles.some((r) => r.role === role || r.role === "super_admin");

  useWhatsappDispatch(role, canDispatchWhatsapp);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();

    navigate({
      to: "/auth",
      search: { redirect: undefined },
      replace: true,
    });
  }

  const allowed = me?.roles.some((r) => r.role === role || r.role === "super_admin");

  const name = me?.profile?.full_name ?? me?.user.email ?? "";

  return (
    <div className="min-h-screen bg-background lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r bg-sidebar p-4 lg:flex">
        <Link to="/" className="mb-8 flex items-center gap-2 px-2">
          <div className="flex size-9 items-center justify-center rounded-xl bg-hero text-primary-foreground">
            <Bus className="size-5" />
          </div>

          <div>
            <div className="font-display text-sm font-bold">Bright Stop Tracker</div>
            <div className="text-xs text-muted-foreground">{ROLE_LABEL[role]}</div>
          </div>
        </Link>

        <nav className="flex flex-1 flex-col gap-1">
          {nav.map((n) => (
            <Link
              key={String(n.to)}
              to={n.to}
              activeOptions={{ exact: !!n.exact }}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&_svg]:size-[18px]"
              activeProps={{
                className: "bg-sidebar-accent !text-sidebar-accent-foreground",
              }}
            >
              {n.icon}
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="border-t pt-4">
          <div className="truncate px-2 text-sm font-semibold">{name}</div>

          <div className="mt-2 flex gap-1">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/app">
                <Repeat />
                Switch
              </Link>
            </Button>

            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut />
              Sign out
            </Button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/85 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-hero text-primary-foreground">
              <Bus className="size-4" />
            </div>

            <span className="font-display text-sm font-bold">{ROLE_LABEL[role]}</span>
          </div>

          <div className="flex gap-1">
            <Button variant="ghost" size="icon" asChild aria-label="Switch role">
              <Link to="/app">
                <Repeat />
              </Link>
            </Button>

            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out">
              <LogOut />
            </Button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:pb-10 lg:pt-8">
          {isLoading ? null : allowed ? (
            children
          ) : (
            <div className="mx-auto mt-16 max-w-sm text-center">
              <ShieldAlert className="mx-auto size-10 text-destructive" />

              <h2 className="mt-3 text-xl font-bold">No access</h2>

              <p className="mt-1 text-sm text-muted-foreground">
                Your account doesn't have the {ROLE_LABEL[role]} role.
              </p>

              <Button className="mt-4" asChild>
                <Link to="/app">Choose a role</Link>
              </Button>
            </div>
          )}
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 grid border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
          style={{
            gridTemplateColumns: `repeat(${Math.min(nav.length, 5)}, minmax(0, 1fr))`,
          }}
        >
          {nav.slice(0, 5).map((n) => (
            <Link
              key={String(n.to)}
              to={n.to}
              activeOptions={{ exact: !!n.exact }}
              className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground [&_svg]:size-5"
              activeProps={{ className: "!text-primary" }}
            >
              {n.icon}
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
