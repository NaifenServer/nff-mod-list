export const FLOATING_LAYER_ID = "floating-layer";

let cachedLayer: HTMLElement | null = null;

export function getFloatingLayer(): HTMLElement {
  if (cachedLayer?.isConnected) {
    return cachedLayer;
  }

  const existing = document.getElementById(FLOATING_LAYER_ID);
  if (existing) {
    cachedLayer = existing;
    return existing;
  }

  const layer = document.createElement("div");
  layer.id = FLOATING_LAYER_ID;
  document.body.appendChild(layer);
  cachedLayer = layer;
  return layer;
}
