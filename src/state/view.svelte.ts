import type { PageView } from "../domain/appearance.js";
import { persistView, readStoredView, removeLegacyViewStorage } from "./storage.js";

export function createViewController() {
  let view = $state<PageView>("list");

  function initView(): void {
    if (typeof window === "undefined") return;
    const saved = readStoredView();
    if (saved) {
      view = saved;
    }
    removeLegacyViewStorage();
  }

  function setView(next: PageView): void {
    view = next;
    persistView(next);
  }

  return {
    get view() {
      return view;
    },
    initView,
    setView,
  };
}
