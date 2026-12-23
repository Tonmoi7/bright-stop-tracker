import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/lib/supabase-auth-attacher";
import { rewriteServerFunctionUrl } from "@/lib/server-function-fetch";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const appOrigin = typeof process === "undefined" ? undefined : process.env["APP_ORIGIN"];
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
  origin: (origin, ctx) =>
    origin === new URL(ctx.request.url).origin || (!!appOrigin && origin === appOrigin),
  secFetchSite: (site, ctx) =>
    site === "same-origin" ||
    (site === "cross-site" && !!appOrigin && ctx.request.headers.get("Origin") === appOrigin),
});

const apiBaseUrl = import.meta.env["VITE_API_BASE_URL"];
const serverFunctionFetch: typeof fetch = (input, init) => {
  if (!apiBaseUrl || typeof window === "undefined") return fetch(input, init);

  const apiUrl = rewriteServerFunctionUrl(
    input,
    window.location.origin,
    apiBaseUrl,
    import.meta.env.BASE_URL,
  );
  if (!apiUrl) return fetch(input, init);

  return input instanceof Request ? fetch(new Request(apiUrl, input), init) : fetch(apiUrl, init);
};

// requestMiddleware runs on every request; functionMiddleware only on server functions, where
// client sendContext is unvalidated input. Append to these arrays, never replace them.
// The auth attacher supplies the bearer token required by authenticated server functions.
export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware, csrfMiddleware],
  serverFns: { fetch: serverFunctionFetch },
}));
