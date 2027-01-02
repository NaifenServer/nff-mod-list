<script lang="ts">
  let {
    iconUrl,
    name,
    seed,
    size = 28,
  }: {
    iconUrl: string | null;
    name: string;
    seed: string;
    size?: number;
  } = $props();

  let broken = $state(false);

  $effect(() => {
    void iconUrl;
    broken = false;
  });

  const TILE_PALETTES: ReadonlyArray<readonly [string, string]> = [
    ["#2d6a4f", "#95d5b2"],
    ["#8b1e3f", "#ffd6e0"],
    ["#1d1135", "#c77dff"],
    ["#0077b6", "#caf0f8"],
    ["#6c584c", "#f0ead2"],
    ["#3d5a80", "#98c1d9"],
    ["#5a189a", "#ffd166"],
    ["#774936", "#edc4b3"],
  ];

  const palette = $derived.by(() => {
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
      hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    }
    return TILE_PALETTES[Math.abs(hash) % TILE_PALETTES.length];
  });

  const initial = $derived(name.trim().slice(0, 1).toUpperCase() || "M");
</script>

{#if iconUrl && !broken}
  <img
    src={iconUrl}
    alt=""
    width={size}
    height={size}
    decoding="async"
    loading="lazy"
    onerror={() => (broken = true)}
    style={`--mc-icon-size:${size}px;`}
    class="mc-mod-icon shrink-0 border border-black bg-black/50 object-cover select-none"
  />
{:else}
  <div
    aria-hidden="true"
    style={`--mc-icon-size:${size}px;--mc-icon-font-size:${Math.max(11, Math.round(size * 0.44))}px;background:${palette[0]};color:${palette[1]};`}
    class="mc-mod-icon shrink-0 flex items-center justify-center border border-black font-bold leading-none select-none shadow-[inset_1px_1px_0_rgba(255,255,255,0.28),inset_-1px_-1px_0_rgba(0,0,0,0.4)]"
  >
    {initial}
  </div>
{/if}
