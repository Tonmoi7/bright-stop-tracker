import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { supabase } from "@/lib/supabase-client";
import { ROLE_HOME, type Role } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/app/bits";

export const Route = createFileRoute("/auth/callback")({
  ssr: false,

  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search["code"] === "string" ? search["code"] : undefined,
    error: typeof search["error"] === "string" ? search["error"] : undefined,
    error_description:
      typeof search["error_description"] === "string" ? search["error_description"] : undefined,
    flow: search["flow"] === "recovery" ? "recovery" : undefined,
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
  }),

  component: AuthCallback,
});

/**
 * Validate an internal redirect and remove the GitHub Pages base path.
 */
function safePath(path?: string): string | undefined {
  if (!path) return undefined;

  try {
    const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);

    const url = new URL(path, window.location.origin);

    if (url.origin !== window.location.origin) {
      return undefined;
    }

    let pathname = url.pathname;

    const basePath = baseUrl.pathname.replace(/\/+$/, "");

    if (basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`))) {
      pathname = pathname.slice(basePath.length) || "/";
    }

    if (!pathname.startsWith("/") || pathname.startsWith("//")) {
      return undefined;
    }

    return `${pathname}${url.search}${url.hash}`;
  } catch {
    return undefined;
  }
}

function AuthCallback() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const started = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (started.current) return;

    started.current = true;

    async function completeSignIn() {
      if (search.error) {
        throw new Error(search.error_description ?? search.error);
      }

      // Retrieve the existing Supabase session.
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();

      if (sessionError) {
        throw sessionError;
      }

      let session = sessionData.session;

      // Exchange the authorization code when using PKCE.
      if (!session && search.code) {
        const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(
          search.code,
        );

        if (exchangeError) {
          throw exchangeError;
        }

        session = data.session;
      }

      if (!session) {
        throw new Error("Google sign-in did not return a valid session. Please sign in again.");
      }

      // Verify the authenticated user.
      const { data: userData, error: userError } = await supabase.auth.getUser();

      if (userError) {
        throw userError;
      }

      if (!userData.user) {
        throw new Error("Your authenticated user could not be loaded.");
      }

      // Handle password recovery separately.
      if (search.flow === "recovery") {
        await navigate({
          to: "/auth/reset-password",
          search: {
            redirect: undefined,
          },
          replace: true,
        });

        return;
      }

      // Use a validated internal redirect if provided.
      const redirectDestination = safePath(search.redirect);

      if (redirectDestination) {
        await navigate({
          to: redirectDestination,
          replace: true,
        });

        return;
      }

      // Load the authenticated user's assigned roles.
      const { data: roles, error: rolesError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userData.user.id);

      if (rolesError) {
        throw new Error(`Unable to load your account role: ${rolesError.message}`);
      }

      const availableRoles = (roles ?? [])
        .map(({ role }) => role)
        .filter(
          (role): role is Role =>
            role === "parent" ||
            role === "driver" ||
            role === "school_admin" ||
            role === "super_admin",
        );

      // Select the user's dashboard.
      const assignedRole = availableRoles[0];

      if (assignedRole) {
        await navigate({
          to: ROLE_HOME[assignedRole],
          replace: true,
        });

        return;
      }

      // No role assigned: open the application entry route.
      await navigate({
        to: "/app",
        replace: true,
      });
    }

    void completeSignIn().catch((cause: unknown) => {
      console.error("Authentication callback failed:", cause);

      setError(
        cause instanceof Error ? cause.message : "An unexpected authentication error occurred.",
      );
    });
  }, [navigate, search.code, search.error, search.error_description, search.flow, search.redirect]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <Panel className="w-full max-w-sm p-6 text-center">
        {error ? (
          <>
            <h1 className="text-xl font-bold">Sign-in failed</h1>

            <p className="mt-2 text-sm text-muted-foreground">{error}</p>

            <Button asChild className="mt-5">
              <Link
                to="/auth"
                search={{
                  redirect: undefined,
                }}
              >
                Return to sign in
              </Link>
            </Button>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto size-6 animate-spin text-primary" />

            <h1 className="mt-3 text-xl font-bold">Finishing sign-in</h1>

            <p className="mt-1 text-sm text-muted-foreground">
              Please wait while we securely verify your account.
            </p>
          </>
        )}
      </Panel>
    </div>
  );
}
