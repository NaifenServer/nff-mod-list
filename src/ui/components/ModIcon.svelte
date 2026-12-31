<script lang="ts">
  import { Package } from "@lucide/svelte";

  let {
    iconUrl,
    name,
    size = "md",
  }: {
    iconUrl: string | null;
    name: string;
    size?: "sm" | "md";
  } = $props();

  let broken = $state(false);

  $effect(() => {
    void iconUrl;
    broken = false;
  });

  const initial = $derived(name.trim().slice(0, 1).toUpperCase() || "M");
  const px = $derived(size === "sm" ? 24 : 40);
</script>

{#if iconUrl && !broken}
  <img
    src={iconUrl}
    alt=""
    width={px}
    height={px}
    decoding="async"
    loading="lazy"
    onerror={() => (broken = true)}
    class={[
      "shrink-0 border bg-muted object-cover select-none",
      size === "sm" ? "size-6 rounded-sm" : "size-10 rounded-md",
    ].join(" ")}
  />
{:else}
  <div
    class={[
      "shrink-0 border bg-muted/70 text-muted-foreground flex items-center justify-center font-mono font-semibold select-none",
      size === "sm" ? "size-6 rounded-sm text-[0.625rem]" : "size-10 rounded-md text-xs",
    ].join(" ")}
    aria-hidden="true"
  >
    {#if initial}
      {initial}
    {:else}
      <Package class={size === "sm" ? "size-3" : "size-4"} />
    {/if}
  </div>
{/if}
