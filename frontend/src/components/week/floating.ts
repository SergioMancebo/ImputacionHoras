import type { CSSProperties } from "react";

/** Posición fija junto a un elemento, sin salirse de la pantalla: debajo o, si
 * queda en la mitad de abajo, encima. */
export function besideStyle(anchor: DOMRect, maxWidth: number): CSSProperties {
  const width = Math.min(maxWidth, window.innerWidth - 16);
  const left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8));
  const above = anchor.bottom > window.innerHeight * 0.6;
  return above
    ? { width, left, bottom: window.innerHeight - anchor.top + 4, maxHeight: anchor.top - 12 }
    : {
        width,
        left,
        top: anchor.bottom + 4,
        maxHeight: window.innerHeight - anchor.bottom - 12,
      };
}
