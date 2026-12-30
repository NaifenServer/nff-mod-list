import { tv, type VariantProps } from "tailwind-variants";

export const badgeVariants = tv({
  base: "inline-flex min-h-5 w-fit shrink-0 items-center justify-center gap-1 rounded-full border px-2 py-0.5 text-[0.6875rem] leading-[1.35] font-medium whitespace-nowrap select-none transition-colors [&>svg]:size-3 [&>svg]:pointer-events-none",
  variants: {
    variant: {
      default: "border-transparent bg-primary text-primary-foreground hover:border-ring",
      secondary: "border-transparent bg-secondary text-secondary-foreground hover:border-ring",
      outline: "border-border text-foreground bg-background hover:border-ring",
      muted: "border-transparent bg-muted text-muted-foreground hover:border-ring",
      serverOnly:
        "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 hover:border-emerald-500/70 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300 dark:hover:border-emerald-400/75",
      serverOnlyActive:
        "border-transparent bg-emerald-700 text-white hover:border-emerald-950/60 dark:bg-emerald-400 dark:text-emerald-950 dark:hover:border-emerald-200",
      clientOptional:
        "border-amber-500/35 bg-amber-500/12 text-amber-800 hover:border-amber-500/70 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300 dark:hover:border-amber-400/75",
      clientOptionalActive:
        "border-transparent bg-amber-700 text-white hover:border-amber-950/60 dark:bg-amber-400 dark:text-amber-950 dark:hover:border-amber-200",
      unknown: "border-border bg-muted/70 text-muted-foreground hover:border-ring",
      unknownActive: "border-transparent bg-muted-foreground text-background hover:border-ring",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export type BadgeVariant = VariantProps<typeof badgeVariants>["variant"];
