<script lang="ts">
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import {
    applyModDisplaySelectValue,
    getModDisplayControls,
    isModDisplayControlDisabled,
    type ModDisplayControl,
    type ModDisplayGroupId,
    resolveModDisplayControlDescription,
    resolveModDisplayControlLabel,
    resolveModDisplaySelectValueLabel,
    resolveSettingsChoiceLabel,
    toggleModDisplayControl,
  } from "../../shared/settingsCatalog.js";
  import * as Select from "../../shadcn/lib/select.js";
  import { Switch } from "../../shadcn/lib/switch.js";
  import SettingsRow from "./SettingsRow.svelte";

  let {
    store,
    group,
    compact = false,
  }: {
    store: CatalogStore;
    group: ModDisplayGroupId;
    compact?: boolean;
  } = $props();

  const controls = $derived<readonly ModDisplayControl[]>(getModDisplayControls(group));
</script>

<div class="divide-y divide-border rounded-xl border bg-card/50">
  {#each controls as control (control.id)}
    {const label = $derived(resolveModDisplayControlLabel(store.locale, control))}
    {
      const description = $derived(resolveModDisplayControlDescription(
        store.locale,
        control,
        store.settings,
      ))
    }
    {const disabled = $derived(isModDisplayControlDisabled(control, store.settings))}
    <SettingsRow {label} {description} {compact} dimmed={disabled}>
      {#if control.kind === "toggle"}
        <Switch
          disabled={disabled}
          checked={store.settings[control.setting]}
          onCheckedChange={() => store.updateSettings(toggleModDisplayControl(control, store.settings))}
          aria-label={label}
        />
      {:else}
        <Select.Root
          type="single"
          disabled={disabled}
          value={store.settings[control.setting]}
          onValueChange={(v) => store.updateSettings(applyModDisplaySelectValue(control, v))}
        >
          <Select.Trigger
            size={compact ? "sm" : "default"}
            class="w-32"
            disabled={disabled}
            aria-label={label}
          >
            <span>
              {resolveModDisplaySelectValueLabel(store.locale, control, store.settings)}
            </span>
          </Select.Trigger>
          <Select.Content>
            {#each control.options as option (option.value)}
              <Select.Item
                value={option.value}
                label={resolveSettingsChoiceLabel(store.locale, option)}
              />
            {/each}
          </Select.Content>
        </Select.Root>
      {/if}
    </SettingsRow>
  {/each}
</div>
