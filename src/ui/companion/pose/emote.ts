import type { CompanionEntity, EmoteDescriptor } from "../types.js";

export function getEmoteDescriptor(companion: CompanionEntity, timeSec: number): EmoteDescriptor {
  if (companion.state === "wave" || companion.state === "greet") {
    return { kind: "bubble", key: "greet" };
  }
  if (companion.state === "shush") {
    return { kind: "bubble", key: "shush" };
  }
  if (
    companion.state === "doze" ||
    companion.state === "snooze_1" ||
    companion.state === "snooze_2"
  ) {
    const count = ((Math.floor(timeSec * 1.6) % 3) + 1) as 1 | 2 | 3;
    return { kind: "doze", count };
  }
  if (companion.state === "sleep") {
    const end = Math.max(2.2, companion.nextDecision);
    if (companion.stateTime >= 1.15 && companion.stateTime < end - 0.55) {
      const count = ((Math.floor(timeSec * 1.6) % 3) + 1) as 1 | 2 | 3;
      return { kind: "doze", count };
    }
    return { kind: "none" };
  }
  return { kind: "none" };
}
