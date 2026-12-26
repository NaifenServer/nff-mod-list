<script lang="ts">
  import { BRAND_ICON_SIZE_CLASS, type BrandIconSize } from "../shared/brandIcon.js";
  import { getPlatformIconSvg, type PlatformIconKey } from "../shared/platformIcons.js";

  let {
    platform,
    colorful = false,
    size = "sm",
    class: className = "",
  }: {
    platform: PlatformIconKey;
    colorful?: boolean;
    size?: BrandIconSize;
    class?: string;
  } = $props();

  const svg = $derived(getPlatformIconSvg(platform, colorful));
</script>

<span
  class={[
    "inline-flex shrink-0 items-center justify-center leading-none align-middle",
    BRAND_ICON_SIZE_CLASS[size],
    className,
  ].join(" ")}
  aria-hidden="true"
>
  {@html svg}
</span>
