"use client";
import { useCallback, useEffect, useState, type RefObject } from "react";

/** Pixels of slack before an edge counts as "more to scroll" (sub-pixel layouts never land on exact 0). */
const TOLERANCE = 2;

const isRtl = (el: Element) => getComputedStyle(el).direction === "rtl";

/**
 * Tracks whether a horizontal scroller has hidden content before its inline start and/or after its inline end,
 * so a tab bar can show edge fades and arrow buttons instead of clipping a tab mid-word.
 * RTL-safe: modern browsers report a negative scrollLeft in RTL, so the distance from the start is |scrollLeft|.
 * `scrollByPage(1)` scrolls ~70% of the visible width toward the inline end, `scrollByPage(-1)` toward the start.
 */
export function useOverflowFades(ref: RefObject<HTMLElement | null>) {
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const max = el.scrollWidth - el.clientWidth;
      const pos = Math.abs(el.scrollLeft);
      const start = max > TOLERANCE && pos > TOLERANCE;
      const end = max > TOLERANCE && max - pos > TOLERANCE;
      setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    el.addEventListener("scroll", schedule, { passive: true });
    // the scroller itself (viewport / layout changes) and its items (labels change width when the language switches)
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    resize?.observe(el);
    for (const child of Array.from(el.children)) resize?.observe(child);
    // switching between English and Arabic flips which physical side is the "start"
    const dir = typeof MutationObserver === "undefined" ? null : new MutationObserver(schedule);
    dir?.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"] });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener("scroll", schedule);
      resize?.disconnect();
      dir?.disconnect();
    };
  }, [ref]);

  const scrollByPage = useCallback((dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const physical = dir * (isRtl(el) ? -1 : 1);
    // no explicit behavior: the scroller's CSS scroll-behavior (smooth, or auto under reduced motion) applies
    el.scrollBy({ left: physical * Math.max(120, el.clientWidth * 0.7) });
  }, [ref]);

  return { start: edges.start, end: edges.end, scrollByPage };
}
