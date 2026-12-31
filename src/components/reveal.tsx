"use client";

import { useEffect, useRef } from "react";

/**
 * Plays the "rise" animation once when the element scrolls into view.
 *
 * Without JS, and for anything already on screen at hydration, the content is
 * plain visible markup, so there is nothing to flash. Only elements that start
 * below the fold are hidden (`reveal-pending`) after hydration, where nobody
 * can see the change, and shown with `reveal-in` when they are about to enter.
 * `prefers-reduced-motion` turns all of it off in CSS.
 */
export function Reveal({
  children,
  index = 0,
  className = "",
}: {
  children: React.ReactNode;
  /** Position in a group; delays the animation by 80 ms per step. */
  index?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;

    el.classList.add("reveal-pending");
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        el.classList.remove("reveal-pending");
        el.classList.add("reveal-in");
        observer.disconnect();
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.classList.remove("reveal-pending");
    };
  }, []);

  return (
    <div ref={ref} className={className} style={{ "--i": index } as React.CSSProperties}>
      {children}
    </div>
  );
}
