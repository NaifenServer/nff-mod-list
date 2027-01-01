import { existsSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { svelteDevtools } from "@sveltejs/vite-devtools-svelte";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

function catalogFixture(): Plugin {
  const serveCatalog = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const pathname = req.url?.split("?", 1)[0];
    if (pathname !== "/catalog.json") {
      next();
      return;
    }

    const fixturePath = existsSync("public/catalog.json")
      ? "public/catalog.json"
      : "public/catalog.example.json";
    try {
      const body = readFileSync(fixturePath, "utf8");
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(body);
    } catch {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "catalog_missing" }));
    }
  };

  return {
    name: "catalog-fixture",
    configureServer(server) {
      server.middlewares.use(serveCatalog);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveCatalog);
    },
  };
}

export default defineConfig({
  resolve: {
    conditions: ["browser"],
  },
  devtools: { apply: "serve" },
  plugins: [svelteDevtools(), tailwindcss(), svelte(), catalogFixture()],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup/i18nLocales.ts"],
  },
});
