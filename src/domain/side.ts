import type { EntryKind, SideRequirement, SideTag } from "./schema.js";

export function getSideTags(side: SideRequirement): readonly SideTag[] {
  switch (side) {
    case "both_required":
      return ["server", "client"];
    case "server_only":
      return ["server"];
    case "client_optional":
    case "client_only":
      return ["client"];
    case "unknown":
      return ["unknown"];
  }
}

export function classifyModrinthSide(
  clientSide: string | null | undefined,
  serverSide: string | null | undefined,
): { side: SideRequirement; detail: string } | null {
  if (!clientSide && !serverSide) return null;
  const cs = clientSide ?? "unknown";
  const ss = serverSide ?? "unknown";

  if (cs === "unsupported" && (ss === "required" || ss === "optional")) {
    return { side: "server_only", detail: `Modrinth: client=${cs}, server=${ss}` };
  }
  if (cs === "required" && ss === "required") {
    return { side: "both_required", detail: `Modrinth: client=${cs}, server=${ss}` };
  }
  if ((cs === "optional" || cs === "required") && (ss === "optional" || ss === "required")) {
    return { side: "client_optional", detail: `Modrinth: client=${cs}, server=${ss}` };
  }
  if (cs === "required" && ss === "unsupported") {
    return { side: "client_only", detail: `Modrinth: client=${cs}, server=${ss}` };
  }
  return null;
}

/**
 * Precedence (ADR-0002, SPEC-0003):
 * Mod Override > Modrinth (client_side + server_side) > JAR manifest hint > plugin server_only / 未知端侧.
 */
export function resolveSideRequirement(input: {
  overrideSide?: SideRequirement;
  modrinthClient?: string | null;
  modrinthServer?: string | null;
  jarSideHint?: SideRequirement;
  kind?: EntryKind;
  loaderName?: string;
}): { side: SideRequirement; detail: string } {
  if (input.overrideSide) {
    return { side: input.overrideSide, detail: "人工覆写" };
  }

  const fromModrinth = classifyModrinthSide(input.modrinthClient, input.modrinthServer);
  if (fromModrinth) {
    return fromModrinth;
  }

  if (input.jarSideHint && input.jarSideHint !== "unknown") {
    return { side: input.jarSideHint, detail: "JAR元数据推断" };
  }

  if (input.kind === "plugin") {
    return {
      side: "server_only",
      detail: input.loaderName ? `${input.loaderName} 插件：仅服务端运行` : "插件：仅服务端运行",
    };
  }

  return { side: "unknown", detail: "待确认端侧" };
}
