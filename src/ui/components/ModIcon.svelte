<script lang="ts">
  import { Package } from "@lucide/svelte";

  let {
    iconUrl,
    name,
  }: {
    iconUrl: string | null;
    name: string;
  } = $props();

  let broken = $state(false);

  $effect(() => {
    void iconUrl;
    broken = false;
  });

  const initial = $derived(name.trim().slice(0, 1).toUpperCase() || "M");
</script>

{#if iconUrl && !broken}
  <img
    src={iconUrl}
    alt=""
    width="40"
    height="40"
    decoding="async"
    loading="lazy"
    onerror={() => (broken = true)}
    class="size-10 shrink-0 rounded-md border bg-muted object-cover"
  />
{:else}
  <div
    class="size-10 shrink-0 rounded-md border bg-muted/70 text-muted-foreground flex items-center justify-center font-mono text-xs font-semibold"
    aria-hidden="true"
  >
    {#if initial}
      {initial}
    {:else}
      <Package class="size-4" />
    {/if}
  </div>
{/if}
