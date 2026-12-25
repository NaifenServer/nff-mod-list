import {
  computeAvailableCategories,
  computeSideCounts,
  evaluateCrossServerQuery,
  filterCrossServerEntries,
  getBestModLink,
  sortCrossServerEntries,
} from "../../domain/catalog.js";
import { getModDisplayNames, getServerDisplayName } from "../../domain/localize.js";
import {
  analyzeQuery,
  autoCloseTrailingQuery,
  COMMAND_CATEGORY_ALIAS_LIST,
  canonicalizeQueryForApply,
  FIELD_ALIAS_LIST,
  findFirstColonIndex,
  findQuerySections,
  getModSearchCandidates,
  getServerSearchCandidates,
  type QueryAnalysis,
  resolveCommandCategoryAlias,
  resolveEffectiveServerPool,
  resolveSortDirection,
  resolveSortField,
  SORT_DIRECTION_ALIAS_LIST,
} from "../../domain/query.js";
import {
  type ActiveSortField,
  type CommandCategory,
  FILTER_FACET_ORDER,
  type FilterFacet,
  type Locale,
  type ModItem,
  type ServerCatalog,
  SIDE_FACET_ORDER,
  SORT_FIELD_ORDER,
} from "../../domain/schema.js";
import { t, translateSideTag, translateTheme } from "../../i18n/index.js";
import {
  analyzeEditContext,
  buildFacetHeaderEdit,
  buildFacetValueEdit,
  buildSortDirectionEdit,
  buildSortFieldEdit,
  type EditContext,
  handleOperatorAutoCapOnSpace,
} from "./commandPaletteEditor.js";
import {
  type ActiveVariantRing,
  clampCaret,
  facetLabel,
  formatQuotedValue,
  matchesSearchTerms,
  type PaletteContextInput,
  type PaletteExecuteOp,
  type PaletteGroup,
  type PaletteItem,
  type PaletteKeyHint,
  type PaletteModelResult,
  type PaletteOpHost,
  type PaletteOpOutcome,
  SECTION_HEADING_KEYS,
  sectionWrapperLabel,
  sortDirectionLabel,
  sortFieldLabel,
  type ZeroMatchAction,
} from "./commandPaletteTypes.js";
import { findVariantRingAtCaret } from "./commandPaletteVariants.js";

export {
  handleOperatorAutoCapOnSpace,
  handleQuoteOvertype,
  isAtDeletableUnitBoundary,
  structuredUnitDelete,
} from "./commandPaletteEditor.js";
export type {
  ActiveVariantRing,
  PaletteActionId,
  PaletteContextInput,
  PaletteExecuteOp,
  PaletteFillRule,
  PaletteGroup,
  PaletteItem,
  PaletteItemKind,
  PaletteKeyHint,
  PaletteMode,
  PaletteModelResult,
  PaletteOpHost,
  PaletteOpOutcome,
  QueryVariantOption,
  VariantFormulaToken,
  VariantMeaningPart,
  ZeroMatchAction,
} from "./commandPaletteTypes.js";
export { formatQuotedValue } from "./commandPaletteTypes.js";

function createPaletteResult(
  analysis: QueryAnalysis,
  fields: Pick<PaletteModelResult, "mode" | "groups"> &
    Partial<Omit<PaletteModelResult, "mode" | "groups" | "items" | "analysis" | "hasHardErrors">>,
): PaletteModelResult {
  return {
    mode: fields.mode,
    activeFacet: fields.activeFacet ?? null,
    groups: fields.groups,
    items: fields.groups.flatMap((g) => g.items),
    matchedModsCount: fields.matchedModsCount ?? 0,
    analysis,
    hasHardErrors: analysis.hasHardErrors,
    isBlockedApply: fields.isBlockedApply ?? analysis.hasHardErrors,
    zeroMatchAction: fields.zeroMatchAction ?? null,
    operatorTabFill: fields.operatorTabFill ?? null,
    variantRing: fields.variantRing ?? null,
  };
}

function withEffectiveServerContext(ctx: PaletteContextInput): PaletteContextInput {
  const closed = autoCloseTrailingQuery(ctx.inputValue);
  const filter = analyzeQuery(closed, undefined, { forApply: true }).plan.filter;
  const pool = resolveEffectiveServerPool(filter, ctx.servers, ctx.locale);
  if (!pool) return ctx;
  if (pool.length === 1) {
    const target = pool[0];
    if (target.id === ctx.activeServer?.id) return ctx;
    return {
      ...ctx,
      activeServer: target,
      availableCategories: computeAvailableCategories(target.mods, ctx.locale),
      sideCounts: computeSideCounts(target.mods),
    };
  }
  const seenModIds = new Set<string>();
  const pooledMods: ModItem[] = [];
  for (const srv of pool) {
    for (const mod of srv.mods) {
      if (!seenModIds.has(mod.id)) {
        seenModIds.add(mod.id);
        pooledMods.push(mod);
      }
    }
  }
  return {
    ...ctx,
    activeServer: pool[0]
      ? {
          ...pool[0],
          id: pool.map((srv) => srv.id).join("+"),
          name: pool.map((srv) => getServerDisplayName(srv, ctx.locale)).join(" + "),
          mods: pooledMods,
        }
      : null,
    availableCategories: computeAvailableCategories(pooledMods, ctx.locale),
    sideCounts: computeSideCounts(pooledMods),
  };
}

function buildAvailableActions(ctx: PaletteContextInput, filterTerm: string): PaletteItem[] {
  const locale = ctx.locale;
  const resetLabel = t(locale, "list.resetFilters");
  const copyPortLabel = t(locale, "header.copyPortTooltip");
  const exportTextLabel = t(locale, "export.textButton");
  const exportMarkdownLabel = t(locale, "export.markdownButton");
  const settingsLabel = t(locale, "settings.open");
  const themeLabel = translateTheme(ctx.theme, locale);
  const cycleThemeLabel = t(locale, "palette.cycleTheme");
  const all: Array<{ item: PaletteItem; keywords: string[] }> = [
    {
      item: {
        id: "action:reset-filters",
        groupId: "actions",
        kind: "action",
        primaryText: resetLabel,
        iconKey: "reset",
        fillRule: "none",
        execute: { type: "action", action: "reset-filters" },
      },
      keywords: ["reset", "clear", "重置", "清空筛选", resetLabel],
    },
    ...(ctx.activeServer?.port != null
      ? [
          {
            item: {
              id: "action:copy-port",
              groupId: "actions",
              kind: "action" as const,
              primaryText: copyPortLabel,
              secondaryText: String(ctx.activeServer.port),
              iconKey: "copy" as const,
              fillRule: "none" as const,
              execute: { type: "action" as const, action: "copy-port" as const },
            },
            keywords: [
              "copy port",
              "port",
              "复制端口",
              String(ctx.activeServer.port),
              copyPortLabel,
            ],
          },
        ]
      : []),
    {
      item: {
        id: "action:export-txt",
        groupId: "actions",
        kind: "action",
        primaryText: exportTextLabel,
        trailingText: String(ctx.filteredCount),
        disabled: ctx.filteredCount === 0,
        iconKey: "export-txt",
        fillRule: "none",
        execute: { type: "action", action: "export-txt" },
      },
      keywords: ["export", "txt", "text", "导出", "文本", exportTextLabel],
    },
    {
      item: {
        id: "action:export-markdown",
        groupId: "actions",
        kind: "action",
        primaryText: exportMarkdownLabel,
        trailingText: String(ctx.filteredCount),
        disabled: ctx.filteredCount === 0,
        iconKey: "export-md",
        fillRule: "none",
        execute: { type: "action", action: "export-markdown" },
      },
      keywords: ["export", "markdown", "md", "导出", "Markdown", exportMarkdownLabel],
    },
    {
      item: {
        id: "action:open-settings",
        groupId: "actions",
        kind: "action",
        primaryText: settingsLabel,
        iconKey: "settings",
        fillRule: "none",
        execute: { type: "action", action: "open-settings" },
      },
      keywords: ["settings", "view", "language", "设置", "视图", settingsLabel],
    },
    {
      item: {
        id: "action:cycle-theme",
        groupId: "actions",
        kind: "action",
        primaryText: cycleThemeLabel,
        secondaryText: themeLabel,
        iconKey: "theme",
        fillRule: "none",
        execute: { type: "action", action: "cycle-theme" },
      },
      keywords: ["theme", "dark", "light", "auto", "主题", "深色", "浅色", themeLabel],
    },
  ];

  return all
    .filter(({ item, keywords }) => matchesSearchTerms(filterTerm, [item.primaryText, ...keywords]))
    .map(({ item }) => item);
}

function buildSortFieldItems(
  ctx: PaletteContextInput,
  caret: number,
  filterTerm: string,
): PaletteItem[] {
  const locale = ctx.locale;
  return SORT_FIELD_ORDER.filter((field) => {
    const label = sortFieldLabel(locale, field);
    const keywords = field === "name" ? ["name", "名称", label] : ["side", "端侧", "端测", label];
    return matchesSearchTerms(filterTerm, keywords);
  }).map((field) => {
    const label = sortFieldLabel(locale, field);
    const active = ctx.sortBy === field;
    const secondary = active
      ? t(locale, "palette.sortCurrent", { dir: sortDirectionLabel(locale, ctx.sortDir) })
      : undefined;
    const edit = buildSortFieldEdit(ctx.inputValue, caret, locale, field);
    return {
      id: `sort:${field}`,
      groupId: "sorts",
      kind: "sort-field" as const,
      primaryText: label,
      secondaryText: secondary,
      active,
      iconKey: "sort" as const,
      fillRule: "query" as const,
      fillValue: edit.nextInput,
      fillCaret: edit.caret,
      execute: { type: "fill" as const, nextInput: edit.nextInput, caret: edit.caret },
    };
  });
}

function buildSortDirectionItems(
  ctx: PaletteContextInput,
  caret: number,
  field: ActiveSortField,
  rawKey: string | undefined,
  filterTerm: string,
): PaletteItem[] {
  const lower = filterTerm.trim().toLowerCase();
  const dirs = (["asc", "desc"] as const).filter((dir) =>
    SORT_DIRECTION_ALIAS_LIST[dir].some((alias) =>
      lower ? alias.toLowerCase().startsWith(lower) : true,
    ),
  );
  return dirs.map((dir) => {
    const dirLabel = sortDirectionLabel(ctx.locale, dir);
    const edit = buildSortDirectionEdit(ctx.inputValue, caret, ctx.locale, field, dir, rawKey);
    return {
      id: `sort-dir:${field}:${dir}`,
      groupId: "sort-directions",
      kind: "sort-direction" as const,
      primaryText: dirLabel,
      secondaryText: `${rawKey ?? sortFieldLabel(ctx.locale, field)}:${dirLabel}`,
      active: ctx.sortBy === field && ctx.sortDir === dir,
      iconKey: "sort" as const,
      fillRule: "query" as const,
      fillValue: edit.nextInput,
      fillCaret: edit.caret,
      execute: { type: "apply-query" as const, query: canonicalizeQueryForApply(edit.nextInput) },
    };
  });
}

function buildFilterFacetItems(
  ctx: PaletteContextInput,
  caret: number,
  filterTerm: string,
): PaletteItem[] {
  return FILTER_FACET_ORDER.filter((facet) =>
    matchesSearchTerms(filterTerm, [facetLabel(ctx.locale, facet), ...FIELD_ALIAS_LIST[facet]]),
  ).map((facet) => {
    const label = facetLabel(ctx.locale, facet);
    let trailingText: string | undefined;
    if (facet === "server") trailingText = String(ctx.servers.length);
    else if (facet === "side") trailingText = String(SIDE_FACET_ORDER.length);
    else if (facet === "category") trailingText = String(ctx.availableCategories.length);
    else if (facet === "mod") {
      trailingText = String(
        (ctx.activeServer?.mods ?? []).filter((m) => m.kind !== "plugin").length,
      );
    } else if (facet === "plugin") {
      trailingText = String(
        (ctx.activeServer?.mods ?? []).filter((m) => m.kind === "plugin").length,
      );
    }
    const edit = buildFacetHeaderEdit(ctx.inputValue, caret, ctx.locale, facet);
    return {
      id: `facet:${facet}`,
      groupId: "filters",
      kind: "filter-facet" as const,
      primaryText: label,
      trailingText,
      iconKey: facet,
      fillRule: "query" as const,
      fillValue: edit.nextInput,
      fillCaret: edit.caret,
      execute: { type: "fill" as const, nextInput: edit.nextInput, caret: edit.caret },
    };
  });
}

function buildModItem(mod: ModItem, groupId: string, locale: Locale): PaletteItem {
  const best = getBestModLink(mod, locale);
  const names = getModDisplayNames(mod, locale);
  const primary = names.primary;
  const secondary = names.secondary ? `${names.secondary} · v${mod.version}` : `v${mod.version}`;
  return {
    id: `mod:${mod.id}`,
    groupId,
    kind: "mod",
    primaryText: primary,
    secondaryText: secondary,
    trailingText: best.direct
      ? best.label
      : t(locale, "palette.searchSuffix", { platform: best.label }),
    iconKey: mod.kind === "plugin" ? "plugin" : "mod",
    fillRule: "none",
    execute: { type: "open-mod", mod },
  };
}

function buildFilterValueItems(
  ctx: PaletteContextInput,
  editCtx: EditContext,
  facet: FilterFacet,
): PaletteItem[] {
  const locale = ctx.locale;
  const term = editCtx.token;
  const makeValueProps = (val: string, isWildcard = false) => {
    const edit = buildFacetValueEdit(ctx, editCtx, facet, val, isWildcard);
    return {
      fillRule: "query" as const,
      fillValue: edit.nextInput,
      fillCaret: edit.caret,
      execute: {
        type: "apply-query" as const,
        query: canonicalizeQueryForApply(edit.nextInput),
      },
    };
  };

  if (facet === "server") {
    return ctx.servers
      .filter((srv) => matchesSearchTerms(term, getServerSearchCandidates(srv, locale)))
      .map((srv) => {
        const displayName = getServerDisplayName(srv, locale);
        return {
          id: `value:server:${srv.id}`,
          groupId: "filter-values",
          kind: "filter-value" as const,
          primaryText: displayName,
          secondaryText: `${srv.loader} / MC ${srv.mcVersion}`,
          trailingText: String(srv.mods.length),
          active: ctx.activeServer?.id === srv.id,
          iconKey: "server" as const,
          ...makeValueProps(displayName),
        };
      });
  }

  if (facet === "side") {
    return SIDE_FACET_ORDER.filter((side) =>
      matchesSearchTerms(term, [translateSideTag(side, locale), side]),
    ).map((side) => {
      const label = translateSideTag(side, locale);
      return {
        id: `value:side:${side}`,
        groupId: "filter-values",
        kind: "filter-value" as const,
        primaryText: label,
        trailingText: String(ctx.sideCounts[side]),
        active: ctx.sideFilters.includes(side),
        iconKey: "side" as const,
        ...makeValueProps(label),
      };
    });
  }

  if (facet === "category") {
    return ctx.availableCategories
      .filter((cat) => matchesSearchTerms(term, [cat.label, cat.id]))
      .map((cat) => ({
        id: `value:category:${cat.label}`,
        groupId: "filter-values",
        kind: "filter-value" as const,
        primaryText: cat.label,
        trailingText: String(cat.count),
        active: ctx.categoryFilters.includes(cat.id),
        iconKey: "category" as const,
        ...makeValueProps(cat.label),
      }));
  }

  const targetKind = facet === "plugin" ? "plugin" : "mod";
  const allLabel = t(locale, targetKind === "plugin" ? "palette.allPlugins" : "palette.allMods");
  const mods = (ctx.activeServer?.mods ?? []).filter((m) =>
    targetKind === "plugin" ? m.kind === "plugin" : m.kind !== "plugin",
  );

  const items: PaletteItem[] = [];
  if (!term || matchesSearchTerms(term, [allLabel, "*"])) {
    items.push({
      id: `value:${facet}:all`,
      groupId: "filter-values",
      kind: "filter-value",
      primaryText: allLabel,
      secondaryText: `${editCtx.rawKey ?? facetLabel(locale, facet)}:*`,
      trailingText: String(mods.length),
      iconKey: facet,
      ...makeValueProps("*", true),
    });
  }

  const matchedMods = mods
    .filter((m) => matchesSearchTerms(term, getModSearchCandidates(m, locale)))
    .slice(0, 40);

  for (const mod of matchedMods) {
    const base = buildModItem(mod, "filter-values", locale);
    items.push({
      ...base,
      kind: "filter-value",
      ...makeValueProps(base.primaryText),
    });
  }

  return items;
}

function buildCommandMenuModel(
  ctx: PaletteContextInput,
  caret: number,
  editCtx: EditContext,
  analysis: QueryAnalysis,
  isEmptyRoot: boolean,
): PaletteModelResult {
  const locale = ctx.locale;
  const filterTerm = editCtx.token;
  const sectionTerm = (category: CommandCategory): string =>
    matchesSearchTerms(filterTerm, [
      t(locale, SECTION_HEADING_KEYS[category]),
      ...COMMAND_CATEGORY_ALIAS_LIST[category],
    ])
      ? ""
      : filterTerm;

  const groups: PaletteGroup[] = [];
  const includeActions = isEmptyRoot || (!editCtx.section && filterTerm.trim() !== "");
  const omitSorts = editCtx.negatedTrigger || editCtx.inNestedParens;

  const pushActions = () => {
    if (!includeActions) return;
    const actions = buildAvailableActions(ctx, sectionTerm("actions"));
    if (actions.length > 0) {
      groups.push({
        id: "actions",
        heading: t(locale, SECTION_HEADING_KEYS.actions),
        items: actions,
      });
    }
  };
  const pushSorts = () => {
    if (omitSorts) return;
    const sorts = buildSortFieldItems(ctx, caret, sectionTerm("sorts"));
    if (sorts.length > 0) {
      groups.push({
        id: "sorts",
        heading: t(locale, SECTION_HEADING_KEYS.sorts),
        items: sorts,
      });
    }
  };
  const pushFilters = () => {
    const facets = buildFilterFacetItems(ctx, caret, sectionTerm("filters"));
    if (facets.length > 0) {
      groups.push({
        id: "filters",
        heading: t(locale, SECTION_HEADING_KEYS.filters),
        items: facets,
      });
    }
  };

  const trailingSection = !editCtx.section
    ? findQuerySections(ctx.inputValue.slice(0, caret).trimEnd()).find(
        (s) => s.end === ctx.inputValue.slice(0, caret).trimEnd().length,
      )
    : undefined;
  const preferSorts = editCtx.section?.kind === "sorts" || trailingSection?.kind === "sorts";

  if (isEmptyRoot) {
    pushActions();
    pushSorts();
    pushFilters();
  } else if (preferSorts) {
    pushSorts();
    pushFilters();
    pushActions();
  } else {
    pushFilters();
    pushSorts();
    pushActions();
  }

  return createPaletteResult(analysis, {
    mode: "root",
    groups,
    isBlockedApply: isEmptyRoot ? false : analysis.hasHardErrors,
  });
}

function buildQueryPreviewModel(
  ctx: PaletteContextInput,
  analysis: QueryAnalysis,
  variantRing: ActiveVariantRing | null = null,
): PaletteModelResult {
  const locale = ctx.locale;
  const rawQuery = ctx.inputValue.trim();
  const applyQueryText = canonicalizeQueryForApply(rawQuery);
  const blocked = analysis.hasHardErrors;

  const applyItem: PaletteItem = {
    id: "apply-query",
    groupId: "query-apply",
    kind: "action",
    primaryText: t(locale, "palette.applyQuery"),
    secondaryText: rawQuery,
    disabled: blocked,
    iconKey: "query",
    fillRule: "none",
    execute: {
      type: "apply-query",
      query: applyQueryText,
    },
  };

  if (blocked) {
    return createPaletteResult(analysis, {
      mode: "query",
      groups: [
        {
          id: "query-apply",
          heading: t(locale, "palette.query"),
          items: [applyItem],
        },
      ],
      isBlockedApply: true,
    });
  }

  const closedPlan = analyzeQuery(autoCloseTrailingQuery(rawQuery), undefined, {
    forApply: true,
  }).plan;
  const pool = evaluateCrossServerQuery(ctx.servers, autoCloseTrailingQuery(rawQuery), locale);
  const matched = filterCrossServerEntries(pool, {
    viewSearch: "",
    sideFilters: ctx.sideFilters,
    categoryFilters: ctx.categoryFilters,
    locale,
  });
  const sorted = closedPlan.sort
    ? sortCrossServerEntries(matched, closedPlan.sort.field, closedPlan.sort.dir, locale)
    : sortCrossServerEntries(matched, ctx.sortBy, ctx.sortDir, locale);

  const uniqueServers: ServerCatalog[] = [];
  const seenServerIds = new Set<string>();
  for (const entry of sorted) {
    if (!seenServerIds.has(entry.server.id)) {
      seenServerIds.add(entry.server.id);
      uniqueServers.push(entry.server);
    }
  }
  const multiServer = uniqueServers.length > 1;
  const matchesHeading = multiServer
    ? t(locale, "palette.crossServerMatchesHeading", { count: sorted.length })
    : t(locale, "palette.matchesHeading", {
        server: uniqueServers[0]
          ? getServerDisplayName(uniqueServers[0], locale)
          : ctx.activeServer
            ? getServerDisplayName(ctx.activeServer, locale)
            : t(locale, "palette.facetServer"),
        count: sorted.length,
      });

  const groups: PaletteGroup[] = [
    {
      id: "query-apply",
      heading: t(locale, "palette.query"),
      items: [applyItem],
    },
    ...(sorted.length > 0
      ? [
          {
            id: "mods",
            heading: matchesHeading,
            items: sorted.slice(0, 40).map((entry) => {
              const item = buildModItem(entry.mod, "mods", locale);
              const serverName = getServerDisplayName(entry.server, locale);
              return {
                ...item,
                id: `mod:${entry.server.id}:${entry.mod.id}`,
                secondaryText: multiServer
                  ? item.secondaryText
                    ? `${serverName} · ${item.secondaryText}`
                    : serverName
                  : item.secondaryText,
              };
            }),
          },
        ]
      : []),
  ];

  return createPaletteResult(analysis, {
    mode: "query",
    groups,
    matchedModsCount: sorted.length,
    isBlockedApply: false,
    variantRing,
  });
}

export function buildPaletteModel(inputCtx: PaletteContextInput): PaletteModelResult {
  const rawInput = inputCtx.inputValue;
  const caret = clampCaret(rawInput, inputCtx.caret);
  const analysis = analyzeQuery(rawInput, caret);
  const ctx = withEffectiveServerContext(inputCtx);
  const locale = ctx.locale;
  const trimmed = rawInput.trim();

  // 1. Empty root input: Actions -> Sorts -> Filters
  if (trimmed === "") {
    return buildCommandMenuModel(
      ctx,
      caret,
      {
        mode: "root",
        section: null,
        explicitColon: false,
        negatedTrigger: false,
        inNestedParens: false,
        token: "",
        quoted: false,
        quoteClosed: true,
        clauseStart: 0,
        tokenStart: 0,
        tokenEnd: 0,
        hasTrailingCompletedClause: false,
      },
      analysis,
      true,
    );
  }

  const editCtx = analyzeEditContext(rawInput, caret);

  // 2. Explicit `:` / `：` command trigger (never inside double quotes).
  if (editCtx.mode === "command" && editCtx.explicitColon) {
    return buildCommandMenuModel(ctx, caret, editCtx, analysis, false);
  }

  // 3. Inside `Sorts:(...)` / `排序:(...)`
  if (editCtx.mode === "sort-value" && editCtx.sortField) {
    const items = buildSortDirectionItems(
      ctx,
      caret,
      editCtx.sortField,
      editCtx.rawKey,
      editCtx.token,
    );
    return createPaletteResult(analysis, {
      mode: "sorts",
      groups:
        items.length > 0
          ? [{ id: "sort-directions", heading: t(locale, "palette.sortDirection"), items }]
          : [],
    });
  }

  if (editCtx.mode === "sort-field" && editCtx.section?.kind === "sorts") {
    const beforeInSec = rawInput.slice(editCtx.section.contentStart, caret);
    const hasCompleteSort = (() => {
      const m = /([A-Za-z\u4e00-\u9fa5]+)[:：]([^\s():："]+)\s*$/.exec(beforeInSec);
      return Boolean(m && resolveSortField(m[1]) !== null && resolveSortDirection(m[2]) !== null);
    })();
    if (hasCompleteSort && !editCtx.token) {
      return buildQueryPreviewModel(inputCtx, analysis);
    }
    const items = buildSortFieldItems(ctx, caret, editCtx.token);
    return createPaletteResult(analysis, {
      mode: "sorts",
      groups: items.length > 0 ? [{ id: "sorts", heading: t(locale, "palette.sorts"), items }] : [],
    });
  }

  // 4. Facet value picker (including re-entering existing completed quotes).
  if (
    editCtx.mode === "facet-value" &&
    editCtx.field &&
    !(!editCtx.quoted && rawInput[caret] === '"')
  ) {
    const items = buildFilterValueItems(ctx, editCtx, editCtx.field);
    let zeroMatchAction: ZeroMatchAction | null = null;
    if (items.length === 0 && editCtx.token.trim().length > 0) {
      if (editCtx.quoted) {
        zeroMatchAction = {
          kind: "exit-quotes",
          tabFill: {
            nextInput: rawInput,
            caret: editCtx.tokenEnd,
          },
          enterApply: canonicalizeQueryForApply(rawInput),
        };
      } else {
        const quoted = buildFacetValueEdit(ctx, editCtx, editCtx.field, editCtx.token, false);
        zeroMatchAction = {
          kind: "auto-quote",
          tabFill: { nextInput: quoted.nextInput, caret: quoted.caret },
          enterApply: canonicalizeQueryForApply(quoted.nextInput),
        };
      }
    }
    return createPaletteResult(analysis, {
      mode: "filter-values",
      activeFacet: editCtx.field,
      groups:
        items.length > 0
          ? [{ id: "filter-values", heading: facetLabel(locale, editCtx.field), items }]
          : [],
      zeroMatchAction,
    });
  }

  // 4.5. Reversible Query Variants ring whenever the caret sits inside an eligible variant block.
  if (!analysis.hasHardErrors) {
    const variantRing = findVariantRingAtCaret(ctx, rawInput, caret, analysis);
    if (variantRing) {
      return buildQueryPreviewModel(inputCtx, analysis, variantRing);
    }
  }

  // 5. Category drill-down at root (`Actions:`, `Sorts:`, `Filters:`, `筛选:`, `排序:`).
  if (editCtx.mode === "root" && !rawInput.includes("(")) {
    const colonIdx = findFirstColonIndex(trimmed);
    const segKey = colonIdx === -1 ? trimmed : trimmed.slice(0, colonIdx);
    const segVal = colonIdx === -1 ? "" : trimmed.slice(colonIdx + 1).trim();
    const catAlias = resolveCommandCategoryAlias(segKey);
    if (catAlias === "actions" && (colonIdx !== -1 || segKey.length > 0)) {
      const actions = buildAvailableActions(ctx, segVal);
      return createPaletteResult(analysis, {
        mode: "actions",
        groups:
          actions.length > 0
            ? [{ id: "actions", heading: t(locale, "palette.actions"), items: actions }]
            : [],
      });
    }
    if (catAlias === "sorts") {
      const sorts = buildSortFieldItems(ctx, caret, segVal);
      return createPaletteResult(analysis, {
        mode: "sorts",
        groups:
          sorts.length > 0
            ? [{ id: "sorts", heading: t(locale, "palette.sorts"), items: sorts }]
            : [],
      });
    }
    if (catAlias === "filters") {
      const facets = buildFilterFacetItems(ctx, caret, segVal);
      return createPaletteResult(analysis, {
        mode: "filters",
        groups:
          facets.length > 0
            ? [{ id: "filters", heading: t(locale, "palette.filters"), items: facets }]
            : [],
      });
    }
  }

  // 6. Root `NOT ` / `NOT (` / `NOT ser` -> Filter Facets (excluding Sorts).
  if (editCtx.mode === "command" && !editCtx.section && editCtx.negatedTrigger) {
    const facets = buildFilterFacetItems(ctx, caret, editCtx.token);
    return createPaletteResult(analysis, {
      mode: "filters",
      groups:
        facets.length > 0
          ? [{ id: "filters", heading: t(locale, "palette.filters"), items: facets }]
          : [],
    });
  }

  // 7. Inside filter section after operator / `(` / partial facet prefix -> Filter Facets menu.
  if (editCtx.mode === "command" && editCtx.section?.kind === "filters") {
    const innerBefore = rawInput.slice(editCtx.section.contentStart, caret);
    const hasTrailingTrigger =
      editCtx.negatedTrigger ||
      /(?:[\s"*)])(?:AND|OR)\s+$/i.test(innerBefore) ||
      /\(\s*$/.test(innerBefore) ||
      editCtx.token.length > 0 ||
      innerBefore.trim().length === 0;
    if (hasTrailingTrigger) {
      const facets = buildFilterFacetItems(ctx, caret, editCtx.token);
      const isOperatorWord = /^(?:and|or|not)$/i.test(editCtx.token);
      const operatorTabFill =
        facets.length === 0 && isOperatorWord
          ? handleOperatorAutoCapOnSpace(rawInput, caret)
          : null;
      return createPaletteResult(analysis, {
        mode: "filters",
        groups:
          facets.length > 0
            ? [{ id: "filters", heading: t(locale, "palette.filters"), items: facets }]
            : [],
        operatorTabFill,
      });
    }
    return buildQueryPreviewModel(inputCtx, analysis);
  }

  // 7. Trailing operator outside sections (`Filters:(...) AND ` or `Filters:(...) NOT `).
  if (editCtx.mode === "command" && !editCtx.section && analysis.sections.length > 0) {
    return buildCommandMenuModel(ctx, caret, editCtx, analysis, false);
  }

  // 8. Completed sections or structured query preview (or blocked hard-error state).
  if (
    analysis.sections.length > 0 ||
    analysis.hasHardErrors ||
    analysis.plan.filter !== null ||
    analysis.plan.sort !== null
  ) {
    return buildQueryPreviewModel(inputCtx, analysis);
  }

  // 9. Root bare-text search mode with bottom fallback `Filter by Mod:"{text}"`.
  const groups: PaletteGroup[] = [];
  const actions = buildAvailableActions(ctx, trimmed);
  if (actions.length > 0) {
    groups.push({ id: "actions", heading: t(locale, "palette.actions"), items: actions });
  }
  const sorts = buildSortFieldItems(ctx, caret, trimmed);
  if (sorts.length > 0) {
    groups.push({ id: "sorts", heading: t(locale, "palette.sorts"), items: sorts });
  }
  const facets = buildFilterFacetItems(ctx, caret, trimmed);
  if (facets.length > 0) {
    groups.push({ id: "filters", heading: t(locale, "palette.filters"), items: facets });
  }

  const mods = (ctx.activeServer?.mods ?? [])
    .filter((m) => matchesSearchTerms(trimmed, getModSearchCandidates(m, locale)))
    .slice(0, 30);
  const filterWrap = sectionWrapperLabel(locale, "filters");
  const modKey = facetLabel(locale, "mod");

  if (mods.length > 0) {
    groups.push({
      id: "mods",
      heading: t(locale, "palette.modsHeading", {
        server: ctx.activeServer ? getServerDisplayName(ctx.activeServer, locale) : "",
      }),
      items: mods.map((m) => {
        const base = buildModItem(m, "mods", locale);
        const filled = `${filterWrap}:(${modKey}:${formatQuotedValue(base.primaryText)})`;
        return {
          ...base,
          fillRule: "query" as const,
          fillValue: filled,
          fillCaret: filled.length - 1,
        };
      }),
    });
  }

  const fallbackQuery = `${filterWrap}:(${modKey}:${formatQuotedValue(trimmed)})`;
  const fallbackItem: PaletteItem = {
    id: "filter-fallback",
    groupId: "filter-fallback",
    kind: "filter-fallback",
    primaryText: t(locale, "palette.filterByModFallback", { text: trimmed }),
    iconKey: "mod",
    fillRule: "query",
    fillValue: fallbackQuery,
    fillCaret: fallbackQuery.length - 1,
    execute: { type: "apply-query", query: fallbackQuery },
  };
  groups.push({
    id: "filter-fallback",
    heading: t(locale, "palette.filters"),
    items: [fallbackItem],
  });

  const nonFallbackCount = groups.slice(0, -1).reduce((sum, g) => sum + g.items.length, 0);
  const isUnmatchedRootNot = trimmed.toLowerCase() === "not" && nonFallbackCount === 0;

  return createPaletteResult(analysis, {
    mode: "search",
    groups,
    matchedModsCount: mods.length,
    isBlockedApply: false,
    operatorTabFill: isUnmatchedRootNot ? { nextInput: "NOT ", caret: 4 } : null,
  });
}

export function applyTabCompletion(_inputValue: string, item: PaletteItem): string | null {
  if (item.disabled || item.fillRule === "none") return null;
  return item.fillValue ?? null;
}

export function getPaletteKeyHints(input: {
  locale: Locale;
  itemCount: number;
  selectedItem: PaletteItem | null;
  isMac: boolean;
  hasActiveVariants?: boolean;
  zeroMatchActionKind?: ZeroMatchAction["kind"] | null;
  hasOperatorTabFill?: boolean;
  canDeleteUnit?: boolean;
  isBlockedApply?: boolean;
}): PaletteKeyHint[] {
  const { locale, zeroMatchActionKind } = input;
  const hints: PaletteKeyHint[] = [];

  if (input.itemCount > 1) {
    hints.push({
      id: "navigate",
      keys: ["↑", "↓"],
      label: t(locale, "palette.hintNavigate"),
    });
  }

  if (input.hasActiveVariants) {
    hints.push({
      id: "autocomplete",
      keys: ["Tab", "⇧Tab"],
      label: t(locale, "palette.hintSwitchVariant"),
    });
  } else if (zeroMatchActionKind === "exit-quotes") {
    hints.push({
      id: "autocomplete",
      keys: ["Tab"],
      label: t(locale, "palette.hintExitQuotes"),
    });
  } else if (
    zeroMatchActionKind === "auto-quote" ||
    input.hasOperatorTabFill ||
    (input.selectedItem && !input.selectedItem.disabled && input.selectedItem.fillRule !== "none")
  ) {
    hints.push({
      id: "autocomplete",
      keys: ["Tab"],
      label: t(locale, "palette.hintFill"),
    });
  }

  const wouldApply =
    zeroMatchActionKind != null ||
    input.selectedItem?.execute.type === "apply-query" ||
    input.selectedItem?.id === "apply-query";
  if (input.isBlockedApply && (!input.selectedItem || input.selectedItem.disabled || wouldApply)) {
    hints.push({
      id: "execute",
      keys: ["Enter"],
      label: t(locale, "palette.hintJumpToError"),
    });
  } else if (zeroMatchActionKind != null) {
    hints.push({
      id: "execute",
      keys: ["Enter"],
      label: t(locale, "palette.hintApply"),
    });
  } else if (input.selectedItem && !input.selectedItem.disabled) {
    let label = t(locale, "palette.hintRun");
    switch (input.selectedItem.kind) {
      case "filter-facet":
      case "sort-field":
        label = t(locale, "palette.hintOpen");
        break;
      case "filter-value":
      case "sort-direction":
      case "variant":
      case "filter-fallback":
        label = t(locale, "palette.hintApply");
        break;
      case "mod":
        label = t(locale, "palette.hintOpenLink");
        break;
      case "action":
        label = t(
          locale,
          input.selectedItem.id === "apply-query" ? "palette.hintApply" : "palette.hintRun",
        );
        break;
    }
    hints.push({
      id: "execute",
      keys: ["Enter"],
      label,
    });
  }

  if (input.canDeleteUnit) {
    hints.push({
      id: "delete-unit",
      keys: [input.isMac ? "⌥⌫" : "Ctrl+⌫"],
      label: t(locale, "palette.hintDeleteUnit"),
    });
  }

  hints.push({
    id: "close",
    keys: ["Esc"],
    label: t(locale, "palette.hintExit"),
  });

  return hints;
}

export function serializeKeyHints(hints: readonly PaletteKeyHint[]): string {
  return hints.map((h) => `${h.id}:${h.keys.join("+")}:${h.label}`).join("|");
}

export function runPaletteOp(op: PaletteExecuteOp, host: PaletteOpHost): PaletteOpOutcome {
  switch (op.type) {
    case "fill":
      return { type: "fill", nextInput: op.nextInput, caret: op.caret };
    case "action":
      switch (op.action) {
        case "reset-filters":
          host.resetFilters();
          break;
        case "copy-port":
          void host.copyServerPort();
          break;
        case "export-txt":
          host.exportFiltered("text");
          break;
        case "export-markdown":
          host.exportFiltered("markdown");
          break;
        case "open-settings":
          host.openSettings();
          break;
        case "cycle-theme":
          host.cycleTheme();
          break;
      }
      return { type: "done", close: true };
    case "apply-query":
      host.applyQuery(op.query);
      return { type: "done", close: true };
    case "open-mod":
      host.openExternal(getBestModLink(op.mod).url);
      return { type: "done", close: true };
  }
}
