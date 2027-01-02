import type { HTMLAnchorAttributes, HTMLButtonAttributes } from "svelte/elements";
import { cn, type WithElementRef } from "./utils.js";

const BASE_CLASSES =
  "focus-visible:border-ring focus-visible:ring-ring/50 rounded-md border border-transparent text-xs font-medium focus-visible:ring-[3px] [&_svg:not([class*='size-'])]:size-4 inline-flex shrink-0 items-center justify-center whitespace-nowrap outline-none select-none transition-[color,background-color,border-color,transform] motion-safe:active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer";

const BUTTON_VARIANT_CLASSES = {
  default: "bg-primary text-primary-foreground hover:bg-primary/90",
  outline: "border-border bg-background hover:bg-accent hover:text-accent-foreground shadow-xs",
  secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
  ghost: "hover:bg-accent hover:text-accent-foreground",
  destructive: "bg-destructive/10 text-destructive hover:bg-destructive/20 border-destructive/30",
  link: "text-primary underline-offset-4 hover:underline",
} as const;

const BUTTON_SIZE_CLASSES = {
  default: "min-h-8 gap-1.5 px-3 py-1",
  xs: "min-h-6 gap-1 rounded px-2 py-0.5 text-[0.6875rem] [&_svg:not([class*='size-'])]:size-3",
  sm: "min-h-7 gap-1 px-2.5 py-1 text-xs [&_svg:not([class*='size-'])]:size-3.5",
  lg: "min-h-9 gap-2 px-4 py-1.5 text-sm",
  icon: "min-h-8 min-w-8 [&_svg:not([class*='size-'])]:size-4",
  "icon-sm": "min-h-7 min-w-7 [&_svg:not([class*='size-'])]:size-3.5",
} as const;

export type ButtonVariant = keyof typeof BUTTON_VARIANT_CLASSES;
export type ButtonSize = keyof typeof BUTTON_SIZE_CLASSES;

export function buttonVariants({
  variant = "default",
  size = "default",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
} = {}): string {
  return cn(BASE_CLASSES, BUTTON_VARIANT_CLASSES[variant], BUTTON_SIZE_CLASSES[size]);
}

export type ButtonProps = WithElementRef<HTMLButtonAttributes> &
  WithElementRef<HTMLAnchorAttributes> & {
    variant?: ButtonVariant;
    size?: ButtonSize;
  };
