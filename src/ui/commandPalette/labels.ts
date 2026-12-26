import type { Locale } from "../../domain/locale.js";
import type { ActiveSortField, FilterFacet, SortDir } from "../../domain/ordering.js";
import {
  COMMAND_CATEGORY_LABEL_KEYS,
  FACET_LABEL_KEYS,
  SECTION_WRAPPER_KEYS,
  SORT_DIRECTION_LABEL_KEYS,
  SORT_FIELD_LABEL_KEYS,
} from "../../domain/query/aliases.js";
import type { QuerySectionKind } from "../../domain/query/types.js";
import { t } from "../../i18n/messages.js";

export {
  COMMAND_CATEGORY_LABEL_KEYS,
  FACET_LABEL_KEYS,
  SECTION_WRAPPER_KEYS,
  SORT_DIRECTION_LABEL_KEYS,
  SORT_FIELD_LABEL_KEYS,
};

export function facetLabel(locale: Locale, facet: FilterFacet): string {
  return t(locale, FACET_LABEL_KEYS[facet]);
}

export function sortFieldLabel(locale: Locale, field: ActiveSortField): string {
  return t(locale, SORT_FIELD_LABEL_KEYS[field]);
}

export function sortDirectionLabel(locale: Locale, dir: SortDir): string {
  return t(locale, SORT_DIRECTION_LABEL_KEYS[dir]);
}

export function sectionWrapperLabel(locale: Locale, kind: QuerySectionKind): string {
  return t(locale, SECTION_WRAPPER_KEYS[kind]);
}
