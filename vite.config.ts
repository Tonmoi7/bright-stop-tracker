import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => {
  const isGithubPages = process.env["GITHUB_PAGES"] === "true";
  const pagesBasePath = "/bright-stop-tracker";

  return {
    base: isGithubPages ? `${pagesBasePath}/` : "/",
    envPrefix: ["VITE_SUPABASE_", "VITE_GOOGLE_MAPS_"],
    plugins: [
      tailwindcss(),
      tanstackStart({
        router: isGithubPages ? { basepath: pagesBasePath } : undefined,
        spa: isGithubPages
          ? { enabled: true, prerender: { outputPath: "/index.html" } }
          : undefined,
        importProtection: {
          behavior: "error",
          client: { files: ["**/server/**"], specifiers: ["server-only"] },
        },
        server: { entry: "server" },
      }),
      ...(command === "build" && !isGithubPages ? [nitro({ preset: "vercel" })] : []),
      viteReact(),
    ],
    resolve: {
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
      tsconfigPaths: true,
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
      ],
    },
  };
});
