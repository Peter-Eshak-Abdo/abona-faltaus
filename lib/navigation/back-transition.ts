"use client";
// lib/navigation/back-transition.ts — going back looks like going back: the page slides away towards the reading
// direction's end while the earlier page comes forward from behind it. One path for the Back button, the browser's
// Back and the phone's gesture: all of them end in a `popstate`.
//
// With the View Transitions API the browser animates two pictures of the page (compositor only; fixed bars stay in
// place). The popstate is held for one frame, until the picture of the old page is taken, and then given to Next.
// Elsewhere, and in Safari's engine (see `pictures`), the new page gets a CSS animation (data-enter="back" in components/ClientLayoutAnimation.tsx).
import { useEffect, useEffectEvent, useLayoutEffect } from "react";

/** Longest time the old picture waits for the new page; it is usually in the router's cache. */
const PATIENCE_MS = 700;
/** How long the saved scroll position is tried while the page is still growing. */
const SCROLL_MS = 1200;

let direction: "forward" | "back" = "forward";
let pictured = false;
let arrived: (() => void) | null = null;
const replayed = new WeakSet<Event>();

export const currentDirection = () => direction;
/** True while the browser itself animates the change: the page must not animate as well. */
export const isPictured = () => pictured;

const still = () => document.documentElement.dataset.motion === "reduced" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Can the browser take the two pictures? Not asked of Safari's engine (the only one with GestureEvent): WebKit 27.2
 * crashes the tab when the transition leaves the running exam, whatever the styles (E2E story EC-22, webkit).
 */
export const pictures = () => "startViewTransition" in document && !("GestureEvent" in window);

/** Runs a change of page as a step back. */
export function goingBack(change: () => void): void {
  direction = "back";
  if (still() || !pictures() || document.visibilityState !== "visible") return change();
  const root = document.documentElement;
  root.dataset.nav = "back";
  pictured = true;
  const transition = document.startViewTransition(async () => {
    const here = new Promise<void>((resolve) => (arrived = resolve));
    change();
    await Promise.race([here, new Promise((resolve) => setTimeout(resolve, PATIENCE_MS))]);
  });
  transition.ready.catch(() => undefined); // skipped (another navigation, hidden tab): the page changes without it
  void transition.finished
    .catch(() => undefined)
    .then(() => {
      pictured = false;
      delete root.dataset.nav;
    });
}

function restoreScroll(top: number): () => void {
  const until = performance.now() + SCROLL_MS;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const type of ["wheel", "touchstart", "keydown"]) window.removeEventListener(type, stop);
  };
  const step = () => {
    window.scrollTo({ top, behavior: "instant" });
    if (Math.abs(window.scrollY - top) > 2 && performance.now() < until) frame = requestAnimationFrame(step);
    else stop();
  };
  for (const type of ["wheel", "touchstart", "keydown"]) window.addEventListener(type, stop, { passive: true });
  step();
  return stop;
}

const scrolls = new Map<string, number>();

/** Used once, by the component that shows the pages. `pathname`: the page on the screen. */
export function useBackTransition(pathname: string): void {
  const onPop = useEffectEvent((event: PopStateEvent, forward: boolean) => {
    if (window.location.pathname === pathname) return; // the same page: a date, a tab, an anchor
    if (forward) {
      direction = "forward";
      return;
    }
    // The browser drew the gesture itself (iOS edge swipe): a second animation would repeat it.
    if (event.hasUAVisualTransition) {
      direction = "back";
      pictured = true;
      setTimeout(() => (pictured = false), PATIENCE_MS);
      return;
    }
    event.stopImmediatePropagation();
    goingBack(() => {
      const again = new PopStateEvent("popstate", { state: event.state });
      replayed.add(again);
      window.dispatchEvent(again);
    });
  });

  useEffect(() => {
    const index = () => ("navigation" in window ? (window.navigation?.currentEntry?.index ?? null) : null);
    let last = index();
    const pop = (event: PopStateEvent) => {
      if (replayed.has(event)) return;
      const now = index();
      const forward = now !== null && last !== null && now > last;
      last = now;
      onPop(event, forward);
    };
    // Moves through the history are compared in `pop`, which comes after this event.
    const pushed = (event: NavigationCurrentEntryChangeEvent) => {
      if (event.navigationType !== "traverse") last = index();
    };
    // Capture: before Next's own listener.
    window.addEventListener("popstate", pop, true);
    window.navigation?.addEventListener("currententrychange", pushed);
    return () => {
      window.removeEventListener("popstate", pop, true);
      window.navigation?.removeEventListener("currententrychange", pushed);
    };
  }, []);

  useLayoutEffect(() => {
    arrived?.();
    arrived = null;
    const cancel = direction === "back" ? restoreScroll(scrolls.get(pathname) ?? 0) : undefined;
    direction = "forward";
    const note = () => {
      if (window.location.pathname === pathname) scrolls.set(pathname, window.scrollY);
    };
    window.addEventListener("scroll", note, { passive: true });
    return () => {
      cancel?.();
      window.removeEventListener("scroll", note);
    };
  }, [pathname]);
}
