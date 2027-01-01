import { afterEach, describe, expect, it, vi } from "vitest";
import { t, tp } from "../../../src/i18n/messages.js";
import { MAX_ANIMATION_FILE_BYTES } from "../../../src/ui/companion/animation/compiler.js";
import {
  armLabel,
  behaviorLabel,
  COMPANION_ANIMATION_EXPORT_FILENAME,
  type CompanionAssetFeedback,
  type CompanionAssetRuntime,
  detectedArmLabel,
  exportCompanionAnimationPack,
  importCompanionAnimationPack,
  serializeCompanionAnimationExport,
  sizeLabel,
  skinLabel,
  uploadCompanionSkin,
} from "../../../src/ui/companion/assets.js";
import { parseUploadedSkinFile } from "../../../src/ui/companion/skin/canvas.js";

vi.mock("../../../src/ui/companion/skin/canvas.js", () => ({
  parseUploadedSkinFile: vi.fn(),
}));

const parseSkinMock = vi.mocked(parseUploadedSkinFile);

function createFeedback(locale: CompanionAssetFeedback["locale"] = "en") {
  const toasts: Array<{ message: string; tone?: "error" }> = [];
  const feedback: CompanionAssetFeedback = {
    locale,
    showToast: (message, tone) => {
      toasts.push({ message, tone });
    },
  };
  return { feedback, toasts };
}

function createRuntime(overrides?: Partial<CompanionAssetRuntime>) {
  const runtime: CompanionAssetRuntime = {
    setCustomSkin: vi.fn(() => true),
    setCustomAnimPack: vi.fn(),
    ...overrides,
  };
  return runtime;
}

afterEach(() => {
  parseSkinMock.mockReset();
  vi.unstubAllGlobals();
});

describe("companion option labels", () => {
  it("resolves every companion skin, arm, size, behavior, and detection label in both locales", () => {
    for (const locale of ["en", "zh-CN"] as const) {
      expect(skinLabel(locale, "naifen")).toBe(t(locale, "settings.companionPresetNaifen"));
      expect(skinLabel(locale, "steve")).toBe(t(locale, "settings.companionPresetSteve"));
      expect(skinLabel(locale, "alex")).toBe(t(locale, "settings.companionPresetAlex"));

      expect(armLabel(locale, "auto")).toBe(t(locale, "settings.companionArmsAuto"));
      expect(armLabel(locale, "classic")).toBe(t(locale, "settings.companionArmsClassic"));
      expect(armLabel(locale, "slim")).toBe(t(locale, "settings.companionArmsSlim"));

      expect(sizeLabel(locale, "small")).toBe(t(locale, "settings.companionSizeSmall"));
      expect(sizeLabel(locale, "medium")).toBe(t(locale, "settings.companionSizeMedium"));
      expect(sizeLabel(locale, "large")).toBe(t(locale, "settings.companionSizeLarge"));
      expect(sizeLabel(locale, "xlarge")).toBe(t(locale, "settings.companionSizeXlarge"));

      expect(behaviorLabel(locale, "active")).toBe(t(locale, "settings.companionBehaviorActive"));
      expect(behaviorLabel(locale, "calm")).toBe(t(locale, "settings.companionBehaviorCalm"));
      expect(behaviorLabel(locale, "still")).toBe(t(locale, "settings.companionBehaviorStill"));

      expect(detectedArmLabel(locale, "classic")).toBe(
        t(locale, "settings.companionDetectedClassic"),
      );
      expect(detectedArmLabel(locale, "slim")).toBe(t(locale, "settings.companionDetectedSlim"));
    }
  });
});

describe("companion skin upload", () => {
  it.each([
    {
      result: { ok: false as const, reason: "too-large" as const },
      key: "companion.skinErrorTooLarge" as const,
    },
    {
      result: { ok: false as const, reason: "not-png" as const },
      key: "companion.skinErrorNotPng" as const,
    },
    {
      result: { ok: false as const, reason: "decode-failed" as const },
      key: "companion.skinErrorDecode" as const,
    },
  ])("reports marked error toast for $result.reason", async ({ result, key }) => {
    parseSkinMock.mockResolvedValueOnce(result);
    const runtime = createRuntime();
    const { feedback, toasts } = createFeedback();

    await uploadCompanionSkin(new File([], "skin.png"), runtime, feedback);

    expect(runtime.setCustomSkin).not.toHaveBeenCalled();
    expect(toasts).toEqual([{ message: t("en", key), tone: "error" }]);
  });

  it("reports invalid dimensions with detected width and height", async () => {
    parseSkinMock.mockResolvedValueOnce({
      ok: false,
      reason: "invalid-dimensions",
      width: 32,
      height: 96,
    });
    const runtime = createRuntime();
    const { feedback, toasts } = createFeedback();

    await uploadCompanionSkin(new File([], "skin.png"), runtime, feedback);

    expect(runtime.setCustomSkin).not.toHaveBeenCalled();
    expect(toasts).toEqual([
      {
        message: t("en", "companion.skinErrorDimensions", { width: 32, height: 96 }),
        tone: "error",
      },
    ]);
  });

  it("persists an uploaded skin and reports its detected arm model", async () => {
    const cases = [
      { detectedModel: "slim" as const, armKey: "settings.companionArmsSlim" as const },
      { detectedModel: "classic" as const, armKey: "settings.companionArmsClassic" as const },
    ];
    for (const { detectedModel, armKey } of cases) {
      const dataUrl = `data:image/png;base64,${detectedModel}`;
      parseSkinMock.mockResolvedValueOnce({ ok: true, dataUrl, detectedModel });
      const runtime = createRuntime();
      const { feedback, toasts } = createFeedback();

      await uploadCompanionSkin(new File([], `${detectedModel}.png`), runtime, feedback);

      expect(runtime.setCustomSkin).toHaveBeenCalledWith(dataUrl, detectedModel);
      expect(toasts).toEqual([
        {
          message: t("en", "companion.skinApplied", {
            name: `${detectedModel}.png`,
            model: t("en", armKey),
          }),
        },
      ]);
    }
  });

  it("reports storage failure after applying the skin to the runtime", async () => {
    parseSkinMock.mockResolvedValueOnce({
      ok: true,
      dataUrl: "data:image/png;base64,AAAA",
      detectedModel: "classic",
    });
    const runtime = createRuntime({ setCustomSkin: vi.fn(() => false) });
    const { feedback, toasts } = createFeedback();

    await uploadCompanionSkin(new File([], "skin.png"), runtime, feedback);

    expect(runtime.setCustomSkin).toHaveBeenCalledOnce();
    expect(toasts).toEqual([{ message: t("en", "companion.skinSaveFailed"), tone: "error" }]);
  });
});

describe("companion animation pack import", () => {
  it("rejects files above the import size limit", async () => {
    const runtime = createRuntime();
    const { feedback, toasts } = createFeedback();
    const file = new File([new Uint8Array(MAX_ANIMATION_FILE_BYTES + 1)], "huge.json");

    await importCompanionAnimationPack(file, runtime, feedback);

    expect(runtime.setCustomAnimPack).not.toHaveBeenCalled();
    expect(toasts).toEqual([{ message: t("en", "companion.animErrorTooLarge"), tone: "error" }]);
  });

  it("reports invalid JSON as a parse error", async () => {
    const runtime = createRuntime();
    const { feedback, toasts } = createFeedback();

    await importCompanionAnimationPack(
      new File(["not-json"], "broken.json", { type: "application/json" }),
      runtime,
      feedback,
    );

    expect(runtime.setCustomAnimPack).not.toHaveBeenCalled();
    expect(toasts).toEqual([{ message: t("en", "companion.animErrorParse"), tone: "error" }]);
  });

  it("rejects JSON with no playable companion animations", async () => {
    const runtime = createRuntime();
    const { feedback, toasts } = createFeedback();
    const payload = JSON.stringify({
      animations: {
        "animation.custom.unknown": {
          loop: false,
          bones: { head: { rotation: [0, 0, 0] } },
        },
      },
    });

    await importCompanionAnimationPack(
      new File([payload], "none.json", { type: "application/json" }),
      runtime,
      feedback,
    );

    expect(runtime.setCustomAnimPack).not.toHaveBeenCalled();
    expect(toasts).toEqual([{ message: t("en", "companion.animErrorInvalid"), tone: "error" }]);
  });

  it("imports playable clips and reports the loaded clip count", async () => {
    const runtime = createRuntime();
    const { feedback, toasts } = createFeedback();
    const payload = JSON.stringify({
      animations: {
        "animation.player.idle": {
          loop: true,
          bones: { head: { rotation: [0, 0, 0] } },
        },
        "animation.player.walk": {
          loop: true,
          bones: { head: { rotation: [0, 0, 0] } },
        },
      },
    });

    await importCompanionAnimationPack(
      new File([payload], "pack.json", { type: "application/json" }),
      runtime,
      feedback,
    );

    const imported = vi.mocked(runtime.setCustomAnimPack).mock.calls[0]?.[0];
    expect(imported).toBeDefined();
    expect(Object.keys(imported ?? {})).toEqual(
      expect.arrayContaining(["idle", "walk", "animation.player.idle", "animation.player.walk"]),
    );
    expect(toasts).toEqual([
      {
        message: tp("en", "companion.animLoaded", 2, { name: "pack.json" }),
      },
    ]);
  });
});

describe("companion animation pack export", () => {
  it("serializes a valid Bedrock animation pack JSON", () => {
    const json = JSON.parse(serializeCompanionAnimationExport()) as Record<string, unknown>;

    expect(json.format_version).toBe("1.8.0");
    expect(json.animations).toBeTypeOf("object");
    expect(Object.keys(json.animations as Record<string, unknown>).length).toBeGreaterThan(0);
  });

  it("downloads the exported filename and reports success", () => {
    const link = {
      href: "",
      download: "",
      click: vi.fn(),
      remove: vi.fn(),
    };
    const appendChild = vi.fn();
    vi.stubGlobal("document", {
      createElement: vi.fn(() => link),
      body: { appendChild },
    });
    const createObjectURL = vi.fn(() => "blob:companion");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    const { feedback, toasts } = createFeedback();

    exportCompanionAnimationPack(feedback);

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(appendChild).toHaveBeenCalledWith(link);
    expect(link.download).toBe(COMPANION_ANIMATION_EXPORT_FILENAME);
    expect(link.click).toHaveBeenCalledOnce();
    expect(link.remove).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:companion");
    expect(toasts).toEqual([{ message: t("en", "companion.animExported") }]);
  });
});
