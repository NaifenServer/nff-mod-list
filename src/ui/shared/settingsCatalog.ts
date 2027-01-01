import { isDarkOnlyView, type PageView, type ThemeMode } from "../../domain/appearance.js";
import type { Locale } from "../../domain/locale.js";
import type {
  DescriptionLines,
  ListDensity,
  MotionMode,
  PlatformLinksVisibility,
  TranslatedDescMode,
  UserSettings,
} from "../../domain/userSettings.js";
import { type MessageKey, t } from "../../i18n/messages.js";
import {
  deleteUnitShortcutLabel,
  paletteShortcutLabel,
  SHORTCUT_KEY_LABELS,
  undoRedoShortcutLabel,
} from "./shortcutLabels.js";

export const SETTINGS_SECTION_IDS = [
  "general",
  "appearance",
  "display",
  "companion",
  "shortcuts",
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTION_IDS)[number];

export interface SettingsSectionDescriptor {
  readonly id: SettingsSectionId;
  readonly labelKey: MessageKey;
  readonly keywords: string;
}

export interface SettingsNavItem {
  readonly id: SettingsSectionId;
  readonly label: string;
  readonly keywords: string;
}

export const SETTINGS_SECTIONS: readonly SettingsSectionDescriptor[] = [
  {
    id: "general",
    labelKey: "settings.navGeneral",
    keywords: "language locale shortcuts reset 语言 快捷键 重置",
  },
  {
    id: "appearance",
    labelKey: "settings.navAppearance",
    keywords:
      "theme light dark follow system view list data table minecraft dirt options motion 主题 视图 列表 表格 我的世界 泥土 选项 动画",
  },
  {
    id: "display",
    labelKey: "settings.navDisplay",
    keywords:
      "preview mod display secondary name missing zh description translate machine density row icons version side badges categories jar filenames platform links fallback 预览 副名称 简介 翻译 密度 图标 版本 端侧 分类 文件名 外链",
  },
  {
    id: "companion",
    labelKey: "settings.navCompanion",
    keywords:
      "companion pet skin steve alex slim classic size scale shadow emote climb drag cursor scroll animation 桌面伙伴 宠物 皮肤 史蒂夫 艾莉克斯 纤细 经典 尺寸 大小 阴影 表情 攀爬 拖拽 光标 滚动 动画 naifen 奶粉",
  },
  {
    id: "shortcuts",
    labelKey: "settings.navShortcuts",
    keywords:
      "keyboard shortcuts command palette colon tab enter esc backspace undo redo 快捷键 命令面板 退格 撤销 重做",
  },
];

export function resolveSettingsSectionLabel(locale: Locale, id: SettingsSectionId): string {
  const section = SETTINGS_SECTIONS.find((entry) => entry.id === id) ?? SETTINGS_SECTIONS[0];
  return t(locale, section.labelKey);
}

export function resolveSettingsNavItems(locale: Locale): SettingsNavItem[] {
  return SETTINGS_SECTIONS.map((section) => ({
    id: section.id,
    label: t(locale, section.labelKey),
    keywords: section.keywords,
  }));
}

export interface ViewOption {
  readonly id: PageView;
  readonly labelKey: MessageKey;
  readonly descKey: MessageKey;
}

export const PAGE_VIEWS: readonly ViewOption[] = [
  {
    id: "list",
    labelKey: "view.listLabel",
    descKey: "view.listDesc",
  },
  {
    id: "table",
    labelKey: "view.tableLabel",
    descKey: "view.tableDesc",
  },
  {
    id: "minecraft",
    labelKey: "view.minecraftLabel",
    descKey: "view.minecraftDesc",
  },
];

function findViewOption(view: PageView): ViewOption {
  return PAGE_VIEWS.find((option) => option.id === view) ?? PAGE_VIEWS[0];
}

export function resolveViewLabel(locale: Locale, view: PageView): string {
  return t(locale, findViewOption(view).labelKey);
}

export function resolveViewDescription(locale: Locale, view: PageView): string {
  return t(locale, findViewOption(view).descKey);
}

export function nextViewId(view: PageView): PageView {
  const index = PAGE_VIEWS.findIndex((option) => option.id === view);
  const nextIndex = index < 0 ? 0 : (index + 1) % PAGE_VIEWS.length;
  return PAGE_VIEWS[nextIndex].id;
}

export interface SettingsChoice<T extends string> {
  readonly value: T;
  readonly labelKey: MessageKey;
}

export function resolveSettingsChoiceLabel(locale: Locale, choice: SettingsChoice<string>): string {
  return t(locale, choice.labelKey);
}

export function resolveSettingsChoiceValueLabel<T extends string>(
  locale: Locale,
  choices: readonly SettingsChoice<T>[],
  value: T,
): string {
  const choice = choices.find((entry) => entry.value === value) ?? choices[0];
  return t(locale, choice.labelKey);
}

export function nextSettingsChoiceValue<T extends string>(
  choices: readonly SettingsChoice<T>[],
  current: T,
): T {
  const index = choices.findIndex((entry) => entry.value === current);
  const nextIndex = index < 0 ? 0 : (index + 1) % choices.length;
  return choices[nextIndex].value;
}

export const LANGUAGE_OPTIONS: readonly SettingsChoice<Locale>[] = [
  { value: "zh-CN", labelKey: "language.zhCN" },
  { value: "en", labelKey: "language.en" },
];

export function resolveLanguageLabel(locale: Locale, value: Locale): string {
  return resolveSettingsChoiceValueLabel(locale, LANGUAGE_OPTIONS, value);
}

export const MOTION_MODE_OPTIONS: readonly SettingsChoice<MotionMode>[] = [
  { value: "system", labelKey: "settings.motionSystem" },
  { value: "standard", labelKey: "settings.motionStandard" },
  { value: "reduce", labelKey: "settings.motionReduce" },
];

export function resolveMotionModeLabel(locale: Locale, mode: MotionMode): string {
  return resolveSettingsChoiceValueLabel(locale, MOTION_MODE_OPTIONS, mode);
}

export const DESCRIPTION_LINE_OPTIONS: readonly SettingsChoice<DescriptionLines>[] = [
  { value: "2-lines", labelKey: "settings.descTwoLines" },
  { value: "1-line", labelKey: "settings.descOneLine" },
  { value: "hidden", labelKey: "settings.descHidden" },
];

export function resolveDescriptionLinesLabel(locale: Locale, mode: DescriptionLines): string {
  return resolveSettingsChoiceValueLabel(locale, DESCRIPTION_LINE_OPTIONS, mode);
}

export const TRANSLATED_DESC_OPTIONS: readonly SettingsChoice<TranslatedDescMode>[] = [
  { value: "always", labelKey: "settings.translatedAlways" },
  { value: "hover", labelKey: "settings.translatedHover" },
  { value: "off", labelKey: "settings.translatedOff" },
];

export function resolveTranslatedDescLabel(locale: Locale, mode: TranslatedDescMode): string {
  return resolveSettingsChoiceValueLabel(locale, TRANSLATED_DESC_OPTIONS, mode);
}

export function resolveTranslatedDescHelpLabel(locale: Locale, mode: TranslatedDescMode): string {
  return t(
    locale,
    mode === "hover" ? "settings.translatedDescHoverHelp" : "settings.translatedDescHelp",
  );
}

export const PLATFORM_LINKS_VISIBILITY_OPTIONS: readonly SettingsChoice<PlatformLinksVisibility>[] =
  [
    { value: "always", labelKey: "settings.linksAlways" },
    { value: "hover", labelKey: "settings.linksOnHover" },
    { value: "hidden", labelKey: "settings.linksHidden" },
  ];

export function resolvePlatformLinksVisibilityLabel(
  locale: Locale,
  mode: PlatformLinksVisibility,
): string {
  return resolveSettingsChoiceValueLabel(locale, PLATFORM_LINKS_VISIBILITY_OPTIONS, mode);
}

export const LIST_DENSITY_OPTIONS: readonly SettingsChoice<ListDensity>[] = [
  { value: "comfortable", labelKey: "settings.densityComfortable" },
  { value: "compact", labelKey: "settings.densityCompact" },
];

export function resolveListDensityLabel(locale: Locale, density: ListDensity): string {
  return resolveSettingsChoiceValueLabel(locale, LIST_DENSITY_OPTIONS, density);
}

export const KEYBOARD_SHORTCUTS_CONTROL = {
  id: "keyboardShortcuts",
  setting: "keyboardShortcuts",
  labelKey: "settings.shortcuts",
} as const;

export function resolveKeyboardShortcutsLabel(locale: Locale): string {
  return t(locale, KEYBOARD_SHORTCUTS_CONTROL.labelKey);
}

export function resolveOnOffLabel(locale: Locale, enabled: boolean): string {
  return t(locale, enabled ? "minecraft.optOn" : "minecraft.optOff");
}

export const MOD_DISPLAY_GROUPS = [
  { id: "naming", headingKey: "settings.subNamingDesc" },
  { id: "elements", headingKey: "settings.subRowElements" },
  { id: "links", headingKey: "settings.subPlatformLinks" },
] as const;

export type ModDisplayGroupId = (typeof MOD_DISPLAY_GROUPS)[number]["id"];

export function resolveModDisplayGroupHeading(locale: Locale, group: ModDisplayGroupId): string {
  const entry =
    MOD_DISPLAY_GROUPS.find((candidate) => candidate.id === group) ?? MOD_DISPLAY_GROUPS[0];
  return t(locale, entry.headingKey);
}

export type ModDisplayToggleSettingKey =
  | "showSecondaryName"
  | "showMissingZhBadge"
  | "showModIcons"
  | "showVersion"
  | "showSideBadges"
  | "showCategories"
  | "showFilenames"
  | "showSearchFallbacks";

export type ModDisplaySelectSettingKey =
  | "descriptionLines"
  | "translatedDesc"
  | "listDensity"
  | "platformLinksVisibility";

export type ModDisplaySettingKey = ModDisplayToggleSettingKey | ModDisplaySelectSettingKey;

export type ModDisplayControlSettings = Pick<UserSettings, ModDisplaySettingKey>;

export interface ModDisplayControlBase {
  readonly id: ModDisplaySettingKey;
  readonly setting: ModDisplaySettingKey;
  readonly labelKey: MessageKey;
  readonly group: ModDisplayGroupId;
  readonly descriptionKey?: MessageKey | ((settings: ModDisplayControlSettings) => MessageKey);
  readonly disabledWhen?: (settings: ModDisplayControlSettings) => boolean;
}

export interface ModDisplayToggleControl extends ModDisplayControlBase {
  readonly kind: "toggle";
  readonly id: ModDisplayToggleSettingKey;
  readonly setting: ModDisplayToggleSettingKey;
}

export interface ModDisplaySelectControl extends ModDisplayControlBase {
  readonly kind: "select";
  readonly id: ModDisplaySelectSettingKey;
  readonly setting: ModDisplaySelectSettingKey;
  readonly options: readonly SettingsChoice<string>[];
}

export type ModDisplayControl = ModDisplayToggleControl | ModDisplaySelectControl;

export function isShowSearchFallbacksDisabled(
  settings: Pick<ModDisplayControlSettings, "platformLinksVisibility">,
): boolean {
  return settings.platformLinksVisibility === "hidden";
}

export const MOD_DISPLAY_CONTROLS: readonly ModDisplayControl[] = [
  {
    kind: "select",
    id: "listDensity",
    setting: "listDensity",
    labelKey: "settings.density",
    group: "elements",
    options: LIST_DENSITY_OPTIONS,
  },
  {
    kind: "toggle",
    id: "showModIcons",
    setting: "showModIcons",
    labelKey: "settings.showModIcons",
    group: "elements",
  },
  {
    kind: "toggle",
    id: "showSecondaryName",
    setting: "showSecondaryName",
    labelKey: "settings.showSecondaryName",
    group: "naming",
  },
  {
    kind: "toggle",
    id: "showMissingZhBadge",
    setting: "showMissingZhBadge",
    labelKey: "settings.showMissingZhBadge",
    group: "naming",
  },
  {
    kind: "select",
    id: "descriptionLines",
    setting: "descriptionLines",
    labelKey: "settings.descriptionLines",
    group: "naming",
    options: DESCRIPTION_LINE_OPTIONS,
  },
  {
    kind: "select",
    id: "translatedDesc",
    setting: "translatedDesc",
    labelKey: "settings.translatedDesc",
    group: "naming",
    descriptionKey: (settings) =>
      settings.translatedDesc === "hover"
        ? "settings.translatedDescHoverHelp"
        : "settings.translatedDescHelp",
    options: TRANSLATED_DESC_OPTIONS,
  },
  {
    kind: "toggle",
    id: "showVersion",
    setting: "showVersion",
    labelKey: "settings.showVersion",
    group: "elements",
  },
  {
    kind: "toggle",
    id: "showSideBadges",
    setting: "showSideBadges",
    labelKey: "settings.showSideBadges",
    group: "elements",
  },
  {
    kind: "toggle",
    id: "showCategories",
    setting: "showCategories",
    labelKey: "settings.showCategories",
    group: "elements",
  },
  {
    kind: "toggle",
    id: "showFilenames",
    setting: "showFilenames",
    labelKey: "settings.showFilenames",
    group: "elements",
  },
  {
    kind: "select",
    id: "platformLinksVisibility",
    setting: "platformLinksVisibility",
    labelKey: "settings.platformLinks",
    group: "links",
    options: PLATFORM_LINKS_VISIBILITY_OPTIONS,
  },
  {
    kind: "toggle",
    id: "showSearchFallbacks",
    setting: "showSearchFallbacks",
    labelKey: "settings.showSearchFallbacks",
    group: "links",
    descriptionKey: "settings.showSearchFallbacksHelp",
    disabledWhen: isShowSearchFallbacksDisabled,
  },
];

export function getModDisplayControls(group?: ModDisplayGroupId): readonly ModDisplayControl[] {
  return group
    ? MOD_DISPLAY_CONTROLS.filter((control) => control.group === group)
    : MOD_DISPLAY_CONTROLS;
}

export function resolveModDisplayControlLabel(locale: Locale, control: ModDisplayControl): string {
  return t(locale, control.labelKey);
}

export function resolveModDisplayControlDescription(
  locale: Locale,
  control: ModDisplayControl,
  settings: ModDisplayControlSettings,
): string | undefined {
  const key =
    typeof control.descriptionKey === "function"
      ? control.descriptionKey(settings)
      : control.descriptionKey;
  return key ? t(locale, key) : undefined;
}

export function isModDisplayControlDisabled(
  control: ModDisplayControl,
  settings: ModDisplayControlSettings,
): boolean {
  return control.disabledWhen?.(settings) ?? false;
}

export function resolveModDisplaySelectValueLabel(
  locale: Locale,
  control: ModDisplaySelectControl,
  settings: ModDisplayControlSettings,
): string {
  return resolveSettingsChoiceValueLabel(
    locale,
    control.options,
    String(settings[control.setting]),
  );
}

export function nextModDisplaySelectValue(
  control: ModDisplaySelectControl,
  settings: ModDisplayControlSettings,
): string {
  return nextSettingsChoiceValue(control.options, String(settings[control.setting]));
}

export function applyModDisplaySelectValue(
  control: ModDisplaySelectControl,
  value: string,
): Partial<UserSettings> {
  return { [control.setting]: value } as Partial<UserSettings>;
}

export function toggleModDisplayControl(
  control: ModDisplayToggleControl,
  settings: ModDisplayControlSettings,
): Partial<UserSettings> {
  const next = !settings[control.setting];
  return { [control.setting]: next } as Partial<UserSettings>;
}

export function isThemeModeDisabled(view: PageView, mode: ThemeMode): boolean {
  return isDarkOnlyView(view) && mode !== "dark";
}

export type SettingsShortcutSectionId = "global" | "palette";

export interface SettingsShortcutRow {
  readonly id: string;
  readonly labelKey: MessageKey;
  readonly keyLabel: (isMac: boolean) => string;
}

export interface SettingsShortcutSection {
  readonly id: SettingsShortcutSectionId;
  readonly titleKey: MessageKey;
  readonly rows: readonly SettingsShortcutRow[];
}

export interface ResolvedSettingsShortcutRow {
  readonly id: string;
  readonly label: string;
  readonly keyLabel: string;
}

export interface ResolvedSettingsShortcutSection {
  readonly id: SettingsShortcutSectionId;
  readonly title: string;
  readonly rows: readonly ResolvedSettingsShortcutRow[];
}

export const SETTINGS_SHORTCUT_SECTIONS: readonly SettingsShortcutSection[] = [
  {
    id: "global",
    titleKey: "settings.subKeybindingsGlobal",
    rows: [
      {
        id: "palette",
        labelKey: "settings.shortcutPalette",
        keyLabel: (isMac) => paletteShortcutLabel(isMac),
      },
      {
        id: "search",
        labelKey: "settings.shortcutSearch",
        keyLabel: () => "/",
      },
      {
        id: "escape",
        labelKey: "settings.shortcutEsc",
        keyLabel: () => SHORTCUT_KEY_LABELS.escape,
      },
    ],
  },
  {
    id: "palette",
    titleKey: "settings.subKeybindingsPalette",
    rows: [
      {
        id: "hintColon",
        labelKey: "settings.shortcutHintColon",
        keyLabel: () => ":",
      },
      {
        id: "tabFill",
        labelKey: "settings.shortcutTabFill",
        keyLabel: () => SHORTCUT_KEY_LABELS.tab,
      },
      {
        id: "arrows",
        labelKey: "settings.shortcutArrows",
        keyLabel: () => SHORTCUT_KEY_LABELS.navigate.join(" / "),
      },
      {
        id: "enter",
        labelKey: "settings.shortcutEnter",
        keyLabel: () => SHORTCUT_KEY_LABELS.enter,
      },
      {
        id: "deleteUnit",
        labelKey: "settings.shortcutDeleteUnit",
        keyLabel: (isMac) => deleteUnitShortcutLabel(isMac),
      },
      {
        id: "undoRedo",
        labelKey: "settings.shortcutUndoRedo",
        keyLabel: (isMac) => undoRedoShortcutLabel(isMac),
      },
    ],
  },
];

export function resolveSettingsShortcuts(
  locale: Locale,
  isMac: boolean,
): readonly ResolvedSettingsShortcutSection[] {
  return SETTINGS_SHORTCUT_SECTIONS.map((section) => ({
    id: section.id,
    title: t(locale, section.titleKey),
    rows: section.rows.map((row) => ({
      id: row.id,
      label: t(locale, row.labelKey),
      keyLabel: row.keyLabel(isMac),
    })),
  }));
}
