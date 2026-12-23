import { vi } from "vitest";

// vi.mock factories hoist above static imports, so fixtures load via dynamic import.
vi.mock("../../src/i18n/locales/en/ui.json", async () => {
  const { FIXTURE_EN_UI } = await import("../fixtures/i18nCatalogs.js");
  return { default: FIXTURE_EN_UI };
});

vi.mock("../../src/i18n/locales/en/servers.json", async () => {
  const { FIXTURE_EN_SERVERS } = await import("../fixtures/i18nCatalogs.js");
  return { default: FIXTURE_EN_SERVERS };
});

vi.mock("../../src/i18n/locales/en/mods.json", async () => {
  const { FIXTURE_EN_MODS } = await import("../fixtures/i18nCatalogs.js");
  return { default: FIXTURE_EN_MODS };
});

vi.mock("../../src/i18n/locales/zh-CN/ui.json", async () => {
  const { FIXTURE_ZH_CN_UI } = await import("../fixtures/i18nCatalogs.js");
  return { default: FIXTURE_ZH_CN_UI };
});

vi.mock("../../src/i18n/locales/zh-CN/servers.json", async () => {
  const { FIXTURE_ZH_CN_SERVERS } = await import("../fixtures/i18nCatalogs.js");
  return { default: FIXTURE_ZH_CN_SERVERS };
});

vi.mock("../../src/i18n/locales/zh-CN/mods.json", async () => {
  const { FIXTURE_ZH_CN_MODS } = await import("../fixtures/i18nCatalogs.js");
  return { default: FIXTURE_ZH_CN_MODS };
});
