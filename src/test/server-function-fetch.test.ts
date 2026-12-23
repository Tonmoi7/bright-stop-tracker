import { describe, expect, it } from "vitest";
import { rewriteServerFunctionUrl } from "@/lib/server-function-fetch";

describe("rewriteServerFunctionUrl", () => {
  it("moves only the Pages server-function path to the configured API origin", () => {
    const result = rewriteServerFunctionUrl(
      "/bright-stop-tracker/_serverFn/abc123?x=1",
      "https://tonmoi7.github.io",
      "https://bright-stop-api.vercel.app",
      "/bright-stop-tracker/",
    );

    expect(result?.href).toBe("https://bright-stop-api.vercel.app/_serverFn/abc123?x=1");
  });

  it("leaves application routes and lookalike paths on the Pages origin", () => {
    expect(
      rewriteServerFunctionUrl(
        "/bright-stop-tracker/parent",
        "https://tonmoi7.github.io",
        "https://bright-stop-api.vercel.app",
        "/bright-stop-tracker/",
      ),
    ).toBeUndefined();
    expect(
      rewriteServerFunctionUrl(
        "/bright-stop-tracker/_serverFn-evil/abc123",
        "https://tonmoi7.github.io",
        "https://bright-stop-api.vercel.app",
        "/bright-stop-tracker/",
      ),
    ).toBeUndefined();
  });
});
