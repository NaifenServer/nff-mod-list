import { getCollator } from "../../../domain/collator.js";
import type { CrossServerModEntry } from "../../../domain/crossServer.js";
import type { Locale } from "../../../domain/locale.js";
import { getModDisplayNames, getServerDisplayName } from "../../../domain/localize/catalog.js";
import { translateCategory } from "../../../i18n/messages.js";
import type { ModDisplaySettings } from "../../shared/modDisplaySettings.js";
import type { TableColumnId } from "./columns.js";
import { buildSettingsColumnVisibility } from "./controller.svelte.js";

export type TableFilterLocalSortKey =
  | "server"
  | "secondaryName"
  | "version"
  | "categories"
  | "filename";

export interface TableFilterLocalSort {
  key: TableFilterLocalSortKey;
  dir: "asc" | "desc";
}

export const TABLE_FILTER_COLUMN_IDS: readonly TableColumnId[] = [
  "icon",
  "name",
  "secondaryName",
  "version",
  "side",
  "categories",
  "filename",
  "links",
];

export function nextTableFilterLocalSort(
  current: TableFilterLocalSort | null,
  key: TableFilterLocalSortKey,
): TableFilterLocalSort | null {
  if (!current || current.key !== key) {
    return { key, dir: "asc" };
  }
  if (current.dir === "asc") {
    return { key, dir: "desc" };
  }
  return null;
}

function comparePrimaryName(
  a: CrossServerModEntry,
  b: CrossServerModEntry,
  collator: Intl.Collator,
  locale: Locale,
): number {
  return collator.compare(
    getModDisplayNames(a.mod, locale).primary,
    getModDisplayNames(b.mod, locale).primary,
  );
}

export function sortCrossServerTableEntries(
  entries: readonly CrossServerModEntry[],
  localSort: TableFilterLocalSort | null,
  locale: Locale,
): CrossServerModEntry[] {
  if (!localSort) {
    return [...entries];
  }

  const collator = getCollator(locale);
  const mult = localSort.dir === "asc" ? 1 : -1;

  return [...entries].sort((a, b) => {
    switch (localSort.key) {
      case "server": {
        const diff = collator.compare(
          getServerDisplayName(a.server, locale),
          getServerDisplayName(b.server, locale),
        );
        if (diff !== 0) return diff * mult;
        return comparePrimaryName(a, b, collator, locale);
      }
      case "secondaryName": {
        const aSec = (getModDisplayNames(a.mod, locale).secondary ?? "").trim();
        const bSec = (getModDisplayNames(b.mod, locale).secondary ?? "").trim();
        const aEmpty = aSec.length === 0;
        const bEmpty = bSec.length === 0;
        if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
        if (aEmpty && bEmpty) return comparePrimaryName(a, b, collator, locale);
        const diff = collator.compare(aSec, bSec);
        if (diff !== 0) return diff * mult;
        return comparePrimaryName(a, b, collator, locale);
      }
      case "version": {
        const diff = collator.compare(a.mod.version, b.mod.version);
        if (diff !== 0) return diff * mult;
        return comparePrimaryName(a, b, collator, locale);
      }
      case "categories": {
        const aRaw = a.mod.categories[0] ?? "";
        const bRaw = b.mod.categories[0] ?? "";
        const aEmpty = aRaw.trim().length === 0;
        const bEmpty = bRaw.trim().length === 0;
        if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
        if (aEmpty && bEmpty) return comparePrimaryName(a, b, collator, locale);
        const diff = collator.compare(
          translateCategory(aRaw, locale),
          translateCategory(bRaw, locale),
        );
        if (diff !== 0) return diff * mult;
        return comparePrimaryName(a, b, collator, locale);
      }
      default: {
        const diff = collator.compare(a.mod.filename, b.mod.filename);
        if (diff !== 0) return diff * mult;
        return comparePrimaryName(a, b, collator, locale);
      }
    }
  });
}

export function resolveTableFilterColumnVisibility(
  settings: ModDisplaySettings,
  overrides: Partial<Record<TableColumnId, boolean>>,
): Record<TableColumnId, boolean> {
  const base = buildSettingsColumnVisibility(settings);
  return {
    icon: overrides.icon ?? base.icon ?? true,
    name: true,
    secondaryName: overrides.secondaryName ?? base.secondaryName ?? true,
    version: overrides.version ?? base.version ?? true,
    side: overrides.side ?? base.side ?? true,
    categories: overrides.categories ?? base.categories ?? true,
    filename: overrides.filename ?? base.filename ?? true,
    links: overrides.links ?? base.links ?? true,
  };
}
