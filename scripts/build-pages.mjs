import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mode = "github-pages";
const env = loadEnv(mode, root, "VITE_");

const requiredVariables = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"];

const missingVariables = requiredVariables.filter((name) => !(process.env[name] || env[name]));

if (missingVariables.length) {
  throw new Error(`Missing GitHub Pages build variable(s): ${missingVariables.join(", ")}`);
}

// Load only the required public frontend environment variables.
for (const name of requiredVariables) {
  process.env[name] ||= env[name];
}

// Enable GitHub Pages SPA configuration.
process.env["GITHUB_PAGES"] = "true";

// Run the Vite production build.
const buildResult = spawnSync(
  process.execPath,
  [path.join(root, "node_modules", "vite", "bin", "vite.js"), "build", "--mode", mode],
  {
    cwd: root,
    env: process.env,
    stdio: "inherit",
  },
);

if (buildResult.error) {
  throw buildResult.error;
}

if (buildResult.status !== 0) {
  throw new Error(`GitHub Pages build exited with status ${buildResult.status ?? "unknown"}.`);
}

// Locate the generated static SPA shell.
const shellCandidates = [
  path.join(root, "dist", "client", "index.html"),
  path.join(root, "dist", "client", "_shell.html"),
  path.join(root, "dist", "index.html"),
  path.join(root, "dist", "_shell.html"),
];

const shellPath = shellCandidates.find(existsSync);

if (!shellPath) {
  throw new Error("TanStack Start did not emit the GitHub Pages SPA shell.");
}

// Prepare GitHub Pages output.
const staticOutput = path.dirname(shellPath);
const pagesOutput = path.join(root, "dist", "pages");

// Remove only the previous GitHub Pages output.
// This does not delete source files or other build directories.
await rm(pagesOutput, { recursive: true, force: true });

await mkdir(pagesOutput, { recursive: true });
await cp(staticOutput, pagesOutput, {
  recursive: true,
  force: true,
});

// Ensure GitHub Pages has an index.html entry point.
const pagesIndex = path.join(pagesOutput, "index.html");

if (path.basename(shellPath) !== "index.html") {
  await copyFile(path.join(pagesOutput, path.basename(shellPath)), pagesIndex);
}

// Support SPA route fallback on GitHub Pages.
await copyFile(pagesIndex, path.join(pagesOutput, "404.html"));

console.log("\nGitHub Pages static build completed successfully.");
console.log(`Output directory: ${pagesOutput}`);
