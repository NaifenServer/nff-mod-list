import { classifyScript } from "./script.js";

const TARGET_SELECTOR = 'h1, h2, h3, [data-slot="dialog-title"], [data-slot="button"], a[href]';

function tagElement(el: Element, tagged: Set<Element>): void {
  if (!(el instanceof HTMLElement)) return;
  if (el.hasAttribute("data-script") && !tagged.has(el)) return;
  if (el.classList.contains("mc-btn") || el.closest(".mc-view-root")) return;
  if (el.tagName === "A" && el.className.includes("inline-flex")) return;
  if (el.querySelector("[data-script]")) {
    const text = el.textContent?.trim() ?? "";
    if (!text) return;
    const isHeading =
      el.tagName === "H1" ||
      el.tagName === "H2" ||
      el.tagName === "H3" ||
      el.getAttribute("data-slot") === "dialog-title";
    if (!isHeading) {
      if (tagged.has(el)) {
        el.removeAttribute("data-script");
        tagged.delete(el);
      }
      return;
    }
  }

  const text = el.textContent?.trim() ?? "";
  if (!text) return;

  const script = classifyScript(text);
  if (el.getAttribute("data-script") !== script) {
    el.setAttribute("data-script", script);
    tagged.add(el);
  }
}

function scanSubtree(node: Node, tagged: Set<Element>): void {
  if (!(node instanceof Element)) return;
  if (node.matches(TARGET_SELECTOR)) {
    tagElement(node, tagged);
  }
  const descendants = node.querySelectorAll(TARGET_SELECTOR);
  for (const el of descendants) {
    tagElement(el, tagged);
  }
}

export function installScriptTagger(root: HTMLElement): () => void {
  const tagged = new Set<Element>();
  scanSubtree(root, tagged);

  const observer =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver((mutations) => {
          for (const mutation of mutations) {
            if (mutation.type === "childList") {
              if (mutation.removedNodes.length > 0 && tagged.size > 0) {
                for (const el of tagged) {
                  if (!el.isConnected) tagged.delete(el);
                }
              }
              for (const node of mutation.addedNodes) {
                scanSubtree(node, tagged);
              }
              const target = mutation.target;
              const owner =
                target instanceof Element
                  ? target.closest(TARGET_SELECTOR)
                  : target.parentElement?.closest(TARGET_SELECTOR);
              if (owner) tagElement(owner, tagged);
            } else if (mutation.type === "characterData") {
              const owner = mutation.target.parentElement?.closest(TARGET_SELECTOR);
              if (owner) tagElement(owner, tagged);
            }
          }
        })
      : null;

  observer?.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  return () => {
    observer?.disconnect();
    for (const el of tagged) {
      el.removeAttribute("data-script");
    }
    tagged.clear();
  };
}
