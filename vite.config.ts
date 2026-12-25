import { svelteDevtools } from "@sveltejs/vite-devtools-svelte";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    conditions: ["browser"],
  },
  devtools: { apply: "serve" },
  plugins: [svelteDevtools(), tailwindcss(), svelte()],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup/i18nLocales.ts"],
  },
});
