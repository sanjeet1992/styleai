// vinext (Next.js API on Vite) + Cloudflare Workers.
// If `npx vinext init --platform=cloudflare` generates a different config, prefer the generated one
// and keep the tailwindcss() plugin.
import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    tailwindcss(),
    vinext(),
    cloudflare({
      viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
    }),
  ],
});
