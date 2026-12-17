<script lang="ts">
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
    width="24"
    height="24"
    decoding="async"
    loading="lazy"
    onerror={() => (broken = true)}
    class="mx-auto block size-6 rounded-sm border border-border bg-muted object-cover"
  />
{:else}
  <span
    class="mx-auto flex size-6 items-center justify-center rounded-sm border border-border bg-muted font-mono text-[0.6875rem] font-medium text-muted-foreground"
    aria-hidden="true"
  >
    {initial}
  </span>
{/if}
