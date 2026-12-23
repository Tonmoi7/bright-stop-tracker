import { describe, expect, it } from "vitest";
import {
  addServerFunctionCorsHeaders,
  createServerFunctionPreflight,
} from "@/lib/server-function-cors.server";

const appOrigin = "https://tonmoi7.github.io";

describe("server-function CORS", () => {
  it("allows preflight only for the configured app origin and POST server functions", () => {
    const response = createServerFunctionPreflight(
      new Request("https://bright-stop-api.vercel.app/_serverFn/abc123", {
        method: "OPTIONS",
        headers: {
          Origin: appOrigin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "authorization, content-type, x-tsr-serverfn",
        },
      }),
      appOrigin,
    );

    expect(response?.status).toBe(204);
    expect(response?.headers.get("Access-Control-Allow-Origin")).toBe(appOrigin);
  });

  it("rejects unapproved origins, methods, headers, and paths", () => {
    const request = (origin: string, method: string, headers: string, path = "/_serverFn/abc") =>
      new Request(`https://bright-stop-api.vercel.app${path}`, {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": method,
          "Access-Control-Request-Headers": headers,
        },
      });

    expect(
      createServerFunctionPreflight(
        request("https://evil.example", "POST", "authorization"),
        appOrigin,
      ),
    ).toBeNull();
    expect(
      createServerFunctionPreflight(request(appOrigin, "DELETE", "authorization"), appOrigin)
        ?.status,
    ).toBe(403);
    expect(
      createServerFunctionPreflight(request(appOrigin, "POST", "x-evil"), appOrigin)?.status,
    ).toBe(403);
    expect(
      createServerFunctionPreflight(
        request(appOrigin, "POST", "authorization", "/api/public/whatsapp/webhook"),
        appOrigin,
      ),
    ).toBeNull();
  });

  it("does not grant CORS access to other origins", () => {
    const request = new Request("https://bright-stop-api.vercel.app/_serverFn/abc", {
      headers: { Origin: "https://evil.example" },
    });
    const response = new Response("ok");

    expect(addServerFunctionCorsHeaders(request, response, appOrigin)).toBe(response);
  });
});
