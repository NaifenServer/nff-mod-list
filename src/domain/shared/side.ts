import type { EntryKind, SideRequirement } from "./catalogSchema.js";

export type SideTag = "server" | "client" | "unknown";

export const SIDE_ORDER: Record<SideRequirement, number> = {
  both_required: 1,
  server_only: 2,
  client_optional: 3,
  client_only: 3,
  unknown: 4,
};

export const SIDE_FACET_ORDER: SideTag[] = ["server", "client", "unknown"];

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
 * Mod Override > Modrinth (client_side + server_side) > JAR manifest hint > plugin server_only / unknown.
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
    return { side: input.overrideSide, detail: "Manual override" };
  }

  const fromModrinth = classifyModrinthSide(input.modrinthClient, input.modrinthServer);
  if (fromModrinth) {
    return fromModrinth;
  }

  if (input.jarSideHint && input.jarSideHint !== "unknown") {
    return { side: input.jarSideHint, detail: "Inferred from JAR metadata" };
  }

  if (input.kind === "plugin") {
    return {
      side: "server_only",
      detail: input.loaderName ? `${input.loaderName} plugin: server-only` : "Plugin: server-only",
    };
  }

  return { side: "unknown", detail: "Unknown" };
}
