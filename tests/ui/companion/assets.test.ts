import { afterEach, describe, expect, it, vi } from "vitest";
import { t, tp } from "../../../src/i18n/messages.js";
import {
  armLabel,
  behaviorLabel,
  COMPANION_ANIMATION_EXPORT_FILENAME,
  type CompanionAssetFeedback,
  type CompanionAssetRuntime,
  detectedArmLabel,
  exportCompanionAnimationPack,
  importCompanionAnimationPack,
  MAX_ANIMATION_FILE_BYTES,
  MAX_SKIN_FILE_BYTES,
  serializeCompanionAnimationExport,
  sizeLabel,
  skinLabel,
  uploadCompanionSkin,
} from "../../../src/ui/companion/assets/index.js";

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

function makePngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

function stubDecodedSkinCanvas(options: { slim: boolean; dataUrl: string }) {
  const pixels = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 80;
    pixels[i + 1] = 120;
    pixels[i + 2] = 200;
    pixels[i + 3] = 255;
  }
  if (options.slim) {
    // Clear unused slim right-arm region [54, 20, 2, 12] to alpha=0.
    for (let y = 20; y < 32; y++) {
      for (let x = 54; x < 56; x++) {
        const idx = (y * 64 + x) * 4;
        pixels[idx + 3] = 0;
      }
    }
  }
  const close = vi.fn();
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width: 64, height: 64, close })),
  );
  const canvas = {
    width: 64,
    height: 64,
    getContext: () => ({
      imageSmoothingEnabled: true,
      drawImage: vi.fn(),
      getImageData: () => ({ data: pixels, width: 64, height: 64 }),
      putImageData: vi.fn(),
    }),
    toDataURL: () => options.dataUrl,
  };
  vi.stubGlobal("document", {
    createElement: vi.fn(() => canvas),
  });
  return { close };
}

afterEach(() => {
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
  it("reports marked error toast for too-large files", async () => {
    const runtime = createRuntime();
    const { feedback, toasts } = createFeedback();
    const file = new File([new Uint8Array(MAX_SKIN_FILE_BYTES + 1)], "huge.png", {
      type: "image/png",
    });

    await uploadCompanionSkin(file, runtime, feedback);

    expect(runtime.setCustomSkin).not.toHaveBeenCalled();
    expect(toasts).toEqual([{ message: t("en", "companion.skinErrorTooLarge"), tone: "error" }]);
  });

  it("reports marked error toast for non-PNG files", async () => {
    const runtime = createRuntime();
    const { feedback, toasts } = createFeedback();
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "photo.jpg", {
      type: "image/jpeg",
    });

    await uploadCompanionSkin(file, runtime, feedback);

    expect(runtime.setCustomSkin).not.toHaveBeenCalled();
    expect(toasts).toEqual([{ message: t("en", "companion.skinErrorNotPng"), tone: "error" }]);
  });

  it("reports marked error toast when image decoding fails", async () => {
    const runtime = createRuntime();
    const { feedback, toasts } = createFeedback();
    const file = new File([new Uint8Array(makePngHeader(64, 64))], "broken.png", {
      type: "image/png",
    });

    await uploadCompanionSkin(file, runtime, feedback);

    expect(runtime.setCustomSkin).not.toHaveBeenCalled();
    expect(toasts).toEqual([{ message: t("en", "companion.skinErrorDecode"), tone: "error" }]);
  });

  it("reports invalid dimensions with detected width and height", async () => {
    const runtime = createRuntime();
    const { feedback, toasts } = createFeedback();
    const file = new File([new Uint8Array(makePngHeader(32, 96))], "skin.png", {
      type: "image/png",
    });

    await uploadCompanionSkin(file, runtime, feedback);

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
      {
        slim: true,
        detectedModel: "slim" as const,
        armKey: "settings.companionArmsSlim" as const,
      },
      {
        slim: false,
        detectedModel: "classic" as const,
        armKey: "settings.companionArmsClassic" as const,
      },
    ];
    for (const { slim, detectedModel, armKey } of cases) {
      const dataUrl = `data:image/png;base64,${detectedModel}`;
      const { close } = stubDecodedSkinCanvas({ slim, dataUrl });
      const runtime = createRuntime();
      const { feedback, toasts } = createFeedback();
      const file = new File([new Uint8Array(makePngHeader(64, 64))], `${detectedModel}.png`, {
        type: "image/png",
      });

      await uploadCompanionSkin(file, runtime, feedback);

      expect(close).toHaveBeenCalledOnce();
      expect(runtime.setCustomSkin).toHaveBeenCalledWith(dataUrl, detectedModel);
      expect(toasts).toEqual([
        {
          message: t("en", "companion.skinApplied", {
            name: `${detectedModel}.png`,
            model: t("en", armKey),
          }),
        },
      ]);
      vi.unstubAllGlobals();
    }
  });

  it("reports storage failure after applying the skin to the runtime", async () => {
    stubDecodedSkinCanvas({ slim: false, dataUrl: "data:image/png;base64,AAAA" });
    const runtime = createRuntime({ setCustomSkin: vi.fn(() => false) });
    const { feedback, toasts } = createFeedback();
    const file = new File([new Uint8Array(makePngHeader(64, 64))], "skin.png", {
      type: "image/png",
    });

    await uploadCompanionSkin(file, runtime, feedback);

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
