"use client";
import { useCallback, useEffect, useRef } from "react";

/**
 * Accessible behaviour for the app's custom (non-Radix) overlays, attached with a ref:
 *
 *   const dialogRef = useModalA11y(onClose, "بحث في الكتاب المقدس");
 *   {open && <div ref={dialogRef} className="fixed inset-0 ...">…</div>}
 *
 * While the element is mounted it is a modal dialog (role="dialog", aria-modal="true", a label),
 * focus moves into it, Tab / Shift+Tab cycle inside it, Escape calls `onClose`, and focus returns to
 * the element that opened it when it unmounts. Only the topmost dialog reacts (nested dialogs work).
 * Call the hook unconditionally; the behaviour follows the element's presence.
 */
const FOCUSABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, audio[controls], video[controls], [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

const stack: HTMLElement[] = [];

export function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hasAttribute("inert") && el.getAttribute("aria-hidden") !== "true" && el.getClientRects().length > 0,
  );
}

export function useModalA11y(onClose?: () => void, label?: string) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  return useCallback(
    (node: HTMLElement | null) => {
      if (!node) return;
      const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (!node.getAttribute("role")) node.setAttribute("role", "dialog");
      node.setAttribute("aria-modal", "true");
      if (label && !node.hasAttribute("aria-label") && !node.hasAttribute("aria-labelledby")) node.setAttribute("aria-label", label);
      if (!node.hasAttribute("tabindex")) node.tabIndex = -1;
      stack.push(node);

      // After the dialog's children have painted (they may animate in).
      const raf = requestAnimationFrame(() => {
        if (node.contains(document.activeElement)) return;
        const autofocus = node.querySelector<HTMLElement>("[autofocus], [data-autofocus]");
        (autofocus ?? focusableIn(node)[0] ?? node).focus({ preventScroll: true });
      });

      const onKey = (e: KeyboardEvent) => {
        if (stack[stack.length - 1] !== node) return;
        if (e.key === "Escape") {
          if (onCloseRef.current) {
            e.stopPropagation();
            onCloseRef.current();
          }
          return;
        }
        if (e.key !== "Tab") return;
        const items = focusableIn(node);
        if (items.length === 0) {
          e.preventDefault();
          node.focus();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || !node.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || !node.contains(active))) {
          e.preventDefault();
          first.focus();
        }
      };
      document.addEventListener("keydown", onKey, true);

      return () => {
        cancelAnimationFrame(raf);
        document.removeEventListener("keydown", onKey, true);
        const i = stack.lastIndexOf(node);
        if (i !== -1) stack.splice(i, 1);
        if (opener && opener.isConnected) opener.focus({ preventScroll: true });
      };
    },
    [label],
  );
}
