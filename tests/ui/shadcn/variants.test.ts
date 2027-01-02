import { describe, expect, it } from "vitest";
import { type BadgeVariant, badgeVariants } from "../../../src/ui/shadcn/lib/badgeVariants.js";
import {
  type ButtonSize,
  type ButtonVariant,
  buttonVariants,
} from "../../../src/ui/shadcn/lib/buttonVariants.js";

const BADGE_DEFAULT_OUTPUT =
  "inline-flex min-h-5 w-fit shrink-0 items-center justify-center gap-1 rounded-full border px-2 py-0.5 text-[0.6875rem] leading-[1.35] font-medium whitespace-nowrap select-none transition-colors [&>svg]:size-3 [&>svg]:pointer-events-none border-transparent bg-primary text-primary-foreground hover:border-ring";

const BUTTON_DEFAULT_OUTPUT =
  "focus-visible:border-ring focus-visible:ring-ring/50 rounded-md border border-transparent text-xs font-medium focus-visible:ring-[3px] [&_svg:not([class*='size-'])]:size-4 inline-flex shrink-0 items-center justify-center whitespace-nowrap outline-none select-none transition-[color,background-color,border-color,transform] motion-safe:active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90 min-h-8 gap-1.5 px-3 py-1";

const BADGE_VARIANT_TOKENS: Record<BadgeVariant, readonly string[]> = {
  default: ["bg-primary", "text-primary-foreground", "hover:border-ring"],
  secondary: ["bg-secondary", "text-secondary-foreground", "hover:border-ring"],
  outline: ["border-border", "text-foreground", "bg-background"],
  muted: ["bg-muted", "text-muted-foreground"],
  serverOnly: [
    "border-emerald-500/30",
    "bg-emerald-500/12",
    "text-emerald-700",
    "dark:hover:border-emerald-400/75",
  ],
  serverOnlyActive: [
    "bg-emerald-700",
    "text-white",
    "dark:bg-emerald-400",
    "dark:text-emerald-950",
  ],
  clientOptional: [
    "border-amber-500/35",
    "bg-amber-500/12",
    "text-amber-800",
    "dark:hover:border-amber-400/75",
  ],
  clientOptionalActive: ["bg-amber-700", "text-white", "dark:bg-amber-400", "dark:text-amber-950"],
  unknown: ["border-border", "bg-muted/70", "text-muted-foreground"],
  unknownActive: ["bg-muted-foreground", "text-background"],
};

const BUTTON_VARIANT_TOKENS: Record<ButtonVariant, readonly string[]> = {
  default: ["bg-primary", "text-primary-foreground", "hover:bg-primary/90"],
  outline: ["border-border", "bg-background", "hover:bg-accent", "shadow-xs"],
  secondary: ["bg-secondary", "text-secondary-foreground", "hover:bg-secondary/80"],
  ghost: ["hover:bg-accent", "hover:text-accent-foreground"],
  destructive: [
    "bg-destructive/10",
    "text-destructive",
    "hover:bg-destructive/20",
    "border-destructive/30",
  ],
  link: ["text-primary", "underline-offset-4", "hover:underline"],
};

const BUTTON_SIZE_TOKENS: Record<ButtonSize, readonly string[]> = {
  default: ["min-h-8", "gap-1.5", "px-3", "py-1"],
  xs: ["min-h-6", "rounded", "text-[0.6875rem]", "[&_svg:not([class*='size-'])]:size-3"],
  sm: ["min-h-7", "px-2.5", "text-xs", "[&_svg:not([class*='size-'])]:size-3.5"],
  lg: ["min-h-9", "px-4", "text-sm"],
  icon: ["min-h-8", "min-w-8", "[&_svg:not([class*='size-'])]:size-4"],
  "icon-sm": ["min-h-7", "min-w-7", "[&_svg:not([class*='size-'])]:size-3.5"],
};

const BUTTON_SIZE_OMITTED_TOKENS: Record<ButtonSize, readonly string[]> = {
  default: [],
  xs: ["rounded-md", "text-xs", "[&_svg:not([class*='size-'])]:size-4"],
  sm: ["[&_svg:not([class*='size-'])]:size-4"],
  lg: ["text-xs"],
  icon: [],
  "icon-sm": ["[&_svg:not([class*='size-'])]:size-4"],
};

function classCount(classes: readonly string[], token: string): number {
  return classes.filter((className) => className === token).length;
}

describe("badgeVariants", () => {
  it("defaults to the default variant when called with no variant", () => {
    const defaultOutput = badgeVariants();
    expect(defaultOutput).toBe(BADGE_DEFAULT_OUTPUT);
    expect(badgeVariants({})).toBe(defaultOutput);
    expect(badgeVariants({ variant: undefined })).toBe(defaultOutput);
  });

  for (const variant of Object.keys(BADGE_VARIANT_TOKENS) as BadgeVariant[]) {
    it(`returns the distinguishing classes for the ${variant} variant`, () => {
      const classes = badgeVariants({ variant }).split(" ");
      for (const token of BADGE_VARIANT_TOKENS[variant]) {
        expect(classes).toContain(token);
      }
    });
  }
});

describe("buttonVariants", () => {
  it("defaults to the default variant and size when omitted", () => {
    const defaultOutput = buttonVariants();
    expect(defaultOutput).toBe(BUTTON_DEFAULT_OUTPUT);
    expect(buttonVariants({})).toBe(defaultOutput);
    expect(buttonVariants({ variant: undefined, size: undefined })).toBe(defaultOutput);
  });

  for (const variant of Object.keys(BUTTON_VARIANT_TOKENS) as ButtonVariant[]) {
    it(`defaults size to default for the ${variant} variant`, () => {
      const classes = buttonVariants({ variant }).split(" ");
      for (const token of [...BUTTON_VARIANT_TOKENS[variant], ...BUTTON_SIZE_TOKENS.default]) {
        expect(classes).toContain(token);
      }
    });
  }

  for (const size of Object.keys(BUTTON_SIZE_TOKENS) as ButtonSize[]) {
    it(`defaults variant to default for the ${size} size`, () => {
      const classes = buttonVariants({ size }).split(" ");
      for (const token of [...BUTTON_VARIANT_TOKENS.default, ...BUTTON_SIZE_TOKENS[size]]) {
        expect(classes).toContain(token);
      }
    });
  }

  for (const variant of Object.keys(BUTTON_VARIANT_TOKENS) as ButtonVariant[]) {
    for (const size of Object.keys(BUTTON_SIZE_TOKENS) as ButtonSize[]) {
      it(`merges the ${variant} variant with the ${size} size`, () => {
        const classes = buttonVariants({ variant, size }).split(" ");
        for (const token of [...BUTTON_VARIANT_TOKENS[variant], ...BUTTON_SIZE_TOKENS[size]]) {
          expect(classes).toContain(token);
        }
        const omitted = [
          ...BUTTON_SIZE_OMITTED_TOKENS[size],
          ...(variant === "outline" || variant === "destructive" ? ["border-transparent"] : []),
        ];
        for (const token of omitted) {
          expect(classes).not.toContain(token);
        }
      });
    }
  }

  it("resolves border-color conflicts for outline and destructive variants", () => {
    for (const variant of ["outline", "destructive"] as const) {
      const classes = buttonVariants({ variant }).split(" ");
      expect(classes).toContain("border");
      expect(classes).not.toContain("border-transparent");
      for (const token of BUTTON_VARIANT_TOKENS[variant]) {
        expect(classes).toContain(token);
      }
    }
  });

  it("replaces conflicting base classes for size xs", () => {
    const classes = buttonVariants({ variant: "default", size: "xs" }).split(" ");
    expect(classes).not.toContain("rounded-md");
    expect(classes).not.toContain("text-xs");
    expect(classes).not.toContain("[&_svg:not([class*='size-'])]:size-4");
    expect(classCount(classes, "rounded")).toBe(1);
    expect(classCount(classes, "text-[0.6875rem]")).toBe(1);
    expect(classCount(classes, "[&_svg:not([class*='size-'])]:size-3")).toBe(1);
  });

  it("replaces conflicting text and svg size classes for size sm", () => {
    const classes = buttonVariants({ variant: "default", size: "sm" }).split(" ");
    expect(classCount(classes, "rounded-md")).toBe(1);
    expect(classCount(classes, "text-xs")).toBe(1);
    expect(classes).not.toContain("[&_svg:not([class*='size-'])]:size-4");
    expect(classCount(classes, "[&_svg:not([class*='size-'])]:size-3.5")).toBe(1);
  });

  it("replaces the base text size while keeping svg size for size lg", () => {
    const classes = buttonVariants({ variant: "default", size: "lg" }).split(" ");
    expect(classes).toContain("rounded-md");
    expect(classes).not.toContain("text-xs");
    expect(classCount(classes, "text-sm")).toBe(1);
    expect(classCount(classes, "[&_svg:not([class*='size-'])]:size-4")).toBe(1);
  });

  it("keeps base text and merges duplicate svg size for size icon", () => {
    const classes = buttonVariants({ variant: "default", size: "icon" }).split(" ");
    expect(classes).toContain("rounded-md");
    expect(classCount(classes, "text-xs")).toBe(1);
    expect(classCount(classes, "[&_svg:not([class*='size-'])]:size-4")).toBe(1);
    expect(classes).toContain("min-h-8");
    expect(classes).toContain("min-w-8");
  });

  it("replaces conflicting svg size for size icon-sm", () => {
    const classes = buttonVariants({ variant: "default", size: "icon-sm" }).split(" ");
    expect(classes).toContain("rounded-md");
    expect(classCount(classes, "text-xs")).toBe(1);
    expect(classes).not.toContain("[&_svg:not([class*='size-'])]:size-4");
    expect(classCount(classes, "[&_svg:not([class*='size-'])]:size-3.5")).toBe(1);
    expect(classes).toContain("min-h-7");
    expect(classes).toContain("min-w-7");
  });

  it("keeps the base rounded, text, and svg sizes for the default size", () => {
    const classes = buttonVariants({ variant: "default", size: "default" }).split(" ");
    expect(classCount(classes, "rounded-md")).toBe(1);
    expect(classCount(classes, "text-xs")).toBe(1);
    expect(classCount(classes, "[&_svg:not([class*='size-'])]:size-4")).toBe(1);
  });
});
