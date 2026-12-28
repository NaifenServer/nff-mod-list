<script lang="ts">
  export type ViewPreviewId = "list" | "table" | "minecraft";

  let {
    viewId,
    size = "compact",
  }: {
    viewId: ViewPreviewId;
    size?: "compact" | "wide";
  } = $props();
</script>

<div
  aria-hidden="true"
  class={[
    "relative w-full overflow-hidden rounded-md border border-border select-none",
    size === "wide" ? "h-24" : "h-20",
  ].join(" ")}
>
  {#if viewId === "list"}
    <div class="flex h-full w-full bg-background">
      <div class="flex w-[28%] shrink-0 flex-col justify-between border-r border-border bg-muted/45 p-2">
        <div class="space-y-1">
          <div class="h-2 w-full rounded-[3px] bg-primary/85"></div>
          <div class="h-1.5 w-4/5 rounded-[3px] bg-muted-foreground/25"></div>
          <div class="h-1.5 w-3/4 rounded-[3px] bg-muted-foreground/20"></div>
        </div>
        <div class="space-y-1">
          <div class="flex items-center gap-1">
            <span class="size-1.5 rounded-[2px] bg-primary/70"></span>
            <span class="h-1 w-3/4 rounded-full bg-muted-foreground/30"></span>
          </div>
          <div class="flex items-center gap-1">
            <span class="size-1.5 rounded-[2px] bg-muted-foreground/35"></span>
            <span class="h-1 w-2/3 rounded-full bg-muted-foreground/25"></span>
          </div>
        </div>
      </div>

      <div class="flex flex-1 flex-col gap-1.5 p-2">
        {#each [0, 1, 2] as rowIdx (rowIdx)}
          <div class="flex items-center justify-between gap-2 rounded-[4px] border border-border/80 bg-card px-1.5 py-1">
            <div class="flex min-w-0 flex-1 items-center gap-1.5">
              <div class="size-3 shrink-0 rounded-[3px] bg-muted-foreground/20"></div>
              <div class="flex-1 space-y-0.5">
                <div class="h-1.5 w-2/3 rounded-full bg-foreground/75"></div>
                <div class="h-1 w-4/5 rounded-full bg-muted-foreground/35"></div>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <span
                class={[
                  "h-1.5 w-3 rounded-full",
                  rowIdx === 1 ? "bg-amber-500/75" : "bg-emerald-500/75",
                ].join(" ")}
              ></span>
              <span class="size-1.5 rounded-full bg-muted-foreground/35"></span>
            </div>
          </div>
        {/each}
      </div>
    </div>
  {:else if viewId === "table"}
    <div class="flex h-full w-full flex-col justify-between bg-background">
      <div class="flex-1 overflow-hidden">
        <div class="grid grid-cols-12 items-center gap-1 border-b border-border bg-muted/60 px-2 py-1.5">
          <div class="col-span-5 h-1.5 w-3/4 rounded-full bg-foreground/55"></div>
          <div class="col-span-2 h-1.5 w-4/5 rounded-full bg-muted-foreground/45"></div>
          <div class="col-span-3 h-1.5 w-3/4 rounded-full bg-muted-foreground/45"></div>
          <div class="col-span-2 h-1.5 w-full rounded-full bg-muted-foreground/35"></div>
        </div>
        {#each [0, 1, 2] as rIdx (rIdx)}
          <div class="grid grid-cols-12 items-center gap-1 border-b border-border/60 px-2 py-1.5">
            <div class="col-span-5 flex items-center gap-1">
              <span class="size-2 shrink-0 rounded-[2px] bg-muted-foreground/25"></span>
              <span class="h-1.5 w-4/5 rounded-full bg-foreground/75"></span>
            </div>
            <div class="col-span-2 h-1.5 w-3/4 rounded-full bg-muted-foreground/40"></div>
            <div class="col-span-3">
              <span
                class={[
                  "block h-1.5 w-4 rounded-full",
                  rIdx === 1 ? "bg-amber-500/75" : "bg-emerald-500/75",
                ].join(" ")}
              ></span>
            </div>
            <div class="col-span-2 flex justify-end gap-0.5">
              <span class="size-1.5 rounded-full bg-emerald-500/60"></span>
              <span class="size-1.5 rounded-full bg-orange-500/60"></span>
              <span class="size-1.5 rounded-full bg-sky-500/60"></span>
            </div>
          </div>
        {/each}
      </div>

      <div class="flex items-center gap-1 border-t border-border bg-muted/45 px-2 py-1">
        <span class="h-2.5 w-8 rounded-[3px] border border-border bg-background"></span>
        <span class="h-2.5 w-7 rounded-[3px] bg-muted-foreground/20"></span>
        <span class="h-2.5 w-7 rounded-[3px] bg-muted-foreground/20"></span>
      </div>
    </div>
  {:else}
    <div class="flex h-full w-full bg-[#1b130d] text-white">
      <div class="flex w-[36%] shrink-0 flex-col gap-1 border-r-2 border-black bg-[#241911] p-1.5">
        <div class="flex items-center gap-1">
          <span class="size-2 shrink-0 bg-[#52a435] border border-black"></span>
          <span class="h-1.5 flex-1 bg-white/80"></span>
        </div>
        <div class="flex gap-0.5">
          <span class="h-2.5 flex-1 border border-[#a0a0a0] bg-black"></span>
          <span class="size-2.5 border border-black bg-[#6b6b6b]"></span>
        </div>
        <div class="flex flex-1 flex-col gap-0.5 border-y border-black bg-[#140e09] p-0.5">
          <div class="flex items-center gap-1 border border-white bg-black px-0.5 py-0.5">
            <span class="size-2 shrink-0 bg-[#2d6a4f]"></span>
            <span class="h-1 flex-1 bg-white/90"></span>
          </div>
          <div class="flex items-center gap-1 px-0.5 py-0.5">
            <span class="size-2 shrink-0 bg-[#8b1e3f]"></span>
            <span class="h-1 flex-1 bg-white/45"></span>
          </div>
          <div class="flex items-center gap-1 px-0.5 py-0.5">
            <span class="size-2 shrink-0 bg-[#3d5a80]"></span>
            <span class="h-1 flex-1 bg-white/45"></span>
          </div>
        </div>
        <div class="h-2 border border-black bg-[#6b6b6b] shadow-[inset_1px_1px_0_#a9a9a9]"></div>
      </div>

      <div class="flex flex-1 flex-col gap-1.5 p-2">
        <div class="flex items-center gap-1.5">
          <span class="size-4 shrink-0 border border-black bg-[#2d6a4f]"></span>
          <div class="flex-1 space-y-1">
            <div class="h-1.5 w-3/4 bg-white/85"></div>
            <div class="h-1 w-1/2 bg-[#55ffff]/80"></div>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-1">
          <span class="h-2 border border-black bg-[#6b6b6b]"></span>
          <span class="h-2 border border-black bg-[#6b6b6b]"></span>
          <span class="h-2 border border-black bg-[#6b6b6b]"></span>
        </div>
        <div class="flex-1 border-t-2 border-black bg-[#140e09] p-1 space-y-1">
          <div class="h-1 w-full bg-white/55"></div>
          <div class="h-1 w-4/5 bg-white/40"></div>
          <div class="flex gap-1 pt-0.5">
            <span class="h-1.5 w-4 border border-[#7bb05f] bg-[#3d5c2e]"></span>
            <span class="h-1.5 w-5 border border-[#5c5c5c] bg-black/50"></span>
          </div>
        </div>
      </div>
    </div>
  {/if}
</div>
