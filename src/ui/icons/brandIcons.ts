// Brand glyphs normalized to a shared 24x24 box. Trusted static SVG strings only.
// Sources: Modrinth loader icon set (packages/assets/icons/tags/loaders), Simple Icons (Modrinth, CurseForge),
// and local mcmod.cn logo SVGs (temp/mcmod-logo).

export const BRAND_ICON_VIEWBOX = "0 0 24 24";

export const BRAND_ICON_SIZE_CLASS = {
  xs: "size-3",
  sm: "size-3.5",
  md: "size-4",
} as const;

export type BrandIconSize = keyof typeof BRAND_ICON_SIZE_CLASS;

export function wrapSvg(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_ICON_VIEWBOX}" width="100%" height="100%" aria-hidden="true" style="display:block">${body}</svg>`;
}
