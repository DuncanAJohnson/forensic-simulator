import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const allowedHosts = [".exe.xyz", ".edtechathon.com"];

export default defineConfig(({ mode }) => ({
  plugins: [
    sveltekit({
      compilerOptions: {
        // Force runes mode for the project, except for libraries. Can be removed in svelte 6.
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes("node_modules") ? undefined : true,
      },
      // Every page is built ahead of time into plain files in dist/.
      adapter: adapter({ pages: "dist", assets: "dist", fallback: "404.html" }),
    }),
  ],
  define: {
    // The Cloudflare Web Analytics token. CF_BEACON_TOKEN is set only on the
    // production Vercel environment, so dev servers, local builds and preview
    // deploys don't count visits. See src/routes/+layout.svelte.
    __CF_BEACON_TOKEN__: JSON.stringify(loadEnv(mode, process.cwd(), "").CF_BEACON_TOKEN ?? ""),
  },
  server: { host: "0.0.0.0", port: 8000, allowedHosts },
  preview: { host: "0.0.0.0", port: 8000, allowedHosts },
  test: {
    // Tests drive plain TypeScript modules; no browser or DOM is needed.
    environment: "node",
    include: ["src/**/*.test.ts"],
    passWithNoTests: true,
  },
}));
