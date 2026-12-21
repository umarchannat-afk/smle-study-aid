"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";

/** Scroll offsets within this many pixels of an edge count as "at the edge" (sub-pixel layouts never hit 0 exactly). */
const TOLERANCE = 2;

export type OverflowFades = {
  /** there is more content before the visible area (toward the inline start) */
  start: boolean;
  /** there is more content after the visible area (toward the inline end) */
  end: boolean;
  /** scroll by ~70% of the visible width; 1 = forward (toward the inline end) in both LTR and RTL */
  scrollByPage: (dir: 1 | -1) => void;
};

/** The scroller's resolved direction (inherited from <html dir> unless the element overrides it). */
function isRtl(element: HTMLElement) {
  return getComputedStyle(element).direction === "rtl";
}

/**
 * Tracks whether a horizontal scroller has hidden content on either side, so a tab bar can show
 * edge fades and arrows only where there is something more to see.
 * RTL-safe: browsers report scrollLeft as 0 at the start and negative toward the end in RTL, so the
 * magnitude is used. Updates on scroll (passive), on resize of the scroller or its children, when
 * children are added or removed, and when the document direction changes.
 */
export function useOverflowFades(ref: RefObject<HTMLElement | null>): OverflowFades {
  const [state, setState] = useState({ start: false, end: false });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const max = element.scrollWidth - element.clientWidth;
      const offset = Math.abs(element.scrollLeft);
      const start = max > TOLERANCE && offset > TOLERANCE;
      const end = max > TOLERANCE && offset < max - TOLERANCE;
      setState((previous) => (previous.start === start && previous.end === end ? previous : { start, end }));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    const observeAll = () => {
      if (!resize) return;
      resize.disconnect();
      resize.observe(element);
      // a translated or renamed tab changes scrollWidth without resizing the scroller itself
      for (const child of Array.from(element.children)) resize.observe(child);
    };
    observeAll();
    const children = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => { observeAll(); schedule(); });
    children?.observe(element, { childList: true });
    const direction = typeof MutationObserver === "undefined" ? null : new MutationObserver(schedule);
    direction?.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"] });

    element.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    measure();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      element.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      resize?.disconnect();
      children?.disconnect();
      direction?.disconnect();
    };
  }, [ref]);

  const scrollByPage = useCallback((dir: 1 | -1) => {
    const element = ref.current;
    if (!element) return;
    // scrollBy works in physical pixels: "forward" is to the left in RTL
    const physical = isRtl(element) ? -dir : dir;
    element.scrollBy({ left: physical * Math.max(element.clientWidth * 0.7, 80) });
  }, [ref]);

  return { start: state.start, end: state.end, scrollByPage };
}
