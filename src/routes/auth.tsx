import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Bus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/app/bits";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({
    redirect: typeof s["redirect"] === "string" ? s["redirect"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in – Bright Stop Tracker" },
      {
        name: "description",
        content: "Sign in to track your child's school bus or manage your school's transport.",
      },
      { property: "og:title", content: "Sign in – Bright Stop Tracker" },
      {
        property: "og:description",
        content: "Secure sign-in for parents, drivers and school staff.",
      },
    ],
  }),
  component: AuthPage,
});

/**
 * Generate URLs using the configured Vite base path.
 * Local development: /
 * GitHub Pages: /bright-stop-tracker/
 */
function getAppUrl(path: string) {
  const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);

  return new URL(path.replace(/^\/+/, ""), baseUrl).toString();
}

/**
 * Allow only same-origin redirects.
 * Remove the GitHub Pages base path before passing
 * the destination to TanStack Router.
 */
function safePath(path?: string) {
  if (!path) return "/app";

  try {
    const url = new URL(path, window.location.origin);

    if (url.origin !== window.location.origin) {
      return "/app";
    }

    const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
    const basePath = baseUrl.pathname;

    let pathname = url.pathname;

    if (basePath !== "/" && pathname.startsWith(basePath)) {
      pathname = `/${pathname.slice(basePath.length)}`;
    }

    if (!pathname.startsWith("/")) {
      return "/app";
    }

    return `${pathname}${url.search}`;
  } catch {
    return "/app";
  }
}

function GoogleG() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);

    try {
      if (mode === "up") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: getAppUrl("auth/callback"),
            data: {
              full_name: name,
            },
          },
        });

        if (error) throw error;

        setSent(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        await navigate({
          to: safePath(search.redirect),
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function sendPasswordReset() {
    if (!email.trim()) {
      toast.error("Enter your email address first");
      return;
    }

    setBusy(true);

    try {
      const callbackUrl = new URL(getAppUrl("auth/callback"));

      callbackUrl.searchParams.set("flow", "recovery");

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: callbackUrl.toString(),
      });

      if (error) throw error;

      setResetSent(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Password reset failed.");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);

    try {
      const callbackUrl = new URL(getAppUrl("auth/callback"));

      if (search.redirect) {
        callbackUrl.searchParams.set("redirect", safePath(search.redirect));
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
        },
      });

      if (error) throw error;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Google sign-in failed.");

      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2">
          <div className="flex size-10 items-center justify-center rounded-xl bg-hero text-primary-foreground">
            <Bus className="size-5" />
          </div>

          <span className="font-display text-lg font-bold">Bright Stop Tracker</span>
        </Link>

        <Panel className="p-6">
          {sent ? (
            <div className="text-center">
              <h1 className="text-xl font-bold">Check your email</h1>

              <p className="mt-2 text-sm text-muted-foreground">
                We sent a confirmation link to {email}. Open it to finish creating your account.
              </p>
            </div>
          ) : resetSent ? (
            <div className="text-center">
              <h1 className="text-xl font-bold">Check your email</h1>

              <p className="mt-2 text-sm text-muted-foreground">
                If an account exists for {email}, we sent a password reset link.
              </p>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-bold">
                {mode === "in" ? "Welcome back" : "Create your account"}
              </h1>

              <p className="mt-1 text-sm text-muted-foreground">
                Parents, drivers and school staff sign in here.
              </p>

              <Button
                type="button"
                variant="outline"
                className="mt-5 h-11 w-full"
                onClick={google}
                disabled={busy}
              >
                <GoogleG />
                Continue with Google
              </Button>

              <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
                <div className="h-px flex-1 bg-border" />
                or
                <div className="h-px flex-1 bg-border" />
              </div>

              <form onSubmit={submit} className="space-y-3">
                {mode === "up" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="n">Full name</Label>

                    <Input id="n" required value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="e">Email</Label>

                  <Input
                    id="e"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="p">Password</Label>

                  <Input
                    id="p"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                <Button type="submit" className="h-11 w-full" disabled={busy}>
                  {busy && <Loader2 className="animate-spin" />}

                  {mode === "in" ? "Sign in" : "Create account"}
                </Button>
              </form>

              {mode === "in" && (
                <button
                  type="button"
                  className="mt-3 w-full text-center text-sm text-muted-foreground"
                  onClick={sendPasswordReset}
                  disabled={busy}
                >
                  Forgot your password?
                </button>
              )}

              <button
                type="button"
                className="mt-4 w-full text-center text-sm text-primary"
                onClick={() => setMode(mode === "in" ? "up" : "in")}
                disabled={busy}
              >
                {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
              </button>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
