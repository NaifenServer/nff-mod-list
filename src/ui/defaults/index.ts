import { installSpringCaret } from "./caret.js";
import { installSpringFocusRing } from "./focusRing.js";
import { installScriptTagger } from "./scriptTagger.js";
import { installSpringSelection } from "./selection.js";
import { createSpringScheduler } from "./spring.js";
import { installBilingualUnderlines } from "./underline.js";

/**
 * Installs all progressive-enhancement bilingual defaults backed by one shared
 * spring scheduler. Returns a teardown function that restores native browser
 * behavior completely.
 */
export function installBilingualDefaults(root: HTMLElement): () => void {
  const doc = root.ownerDocument;
  const win = doc.defaultView ?? (typeof window === "undefined" ? null : window);
  const scheduler = createSpringScheduler(doc, win);

  const cleanups = [
    installScriptTagger(root),
    installSpringFocusRing(doc, scheduler),
    installSpringSelection(doc, scheduler),
    installSpringCaret(doc, scheduler),
    installBilingualUnderlines(root, scheduler),
  ];

  return () => {
    for (let i = cleanups.length - 1; i >= 0; i -= 1) {
      cleanups[i]?.();
    }
    scheduler.destroy();
  };
}
