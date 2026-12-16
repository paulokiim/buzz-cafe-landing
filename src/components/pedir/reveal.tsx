"use client";

import type { CSSProperties, HTMLAttributes, Ref } from "react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

type RevealProps = HTMLAttributes<HTMLElement> & {
  as?: "div" | "li";
  delay?: number;
  effect?: "fade-up" | "slide-left" | "scale-in";
};

type RevealCallback = (entry: IntersectionObserverEntry) => void;

let cachedObserverCtor: typeof IntersectionObserver | undefined;
let sharedObserver: IntersectionObserver | null = null;
let sharedCallbacks = new WeakMap<Element, RevealCallback>();

function getSharedRevealObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === "undefined") {
    return null;
  }

  if (!sharedObserver || cachedObserverCtor !== IntersectionObserver) {
    cachedObserverCtor = IntersectionObserver;
    sharedCallbacks = new WeakMap<Element, RevealCallback>();
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          sharedCallbacks.get(entry.target)?.(entry);
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.16 }
    );
  }

  return sharedObserver;
}

export function Reveal({
  as = "div",
  children,
  className,
  delay = 0,
  effect = "fade-up",
  style,
  ...props
}: RevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const node = ref.current;

    if (!node) {
      return;
    }

    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const observer = getSharedRevealObserver();

    if (!observer) {
      return;
    }

    let settled = false;
    let safetyTimer: number | undefined;

    const revealNow = () => {
      settled = true;
      if (safetyTimer !== undefined) {
        window.clearTimeout(safetyTimer);
        safetyTimer = undefined;
      }
      sharedCallbacks.delete(node);
      observer.unobserve(node);
      setIsVisible(true);
    };

    sharedCallbacks.set(node, (entry) => {
      if (settled) {
        return;
      }

      if (entry.isIntersecting) {
        revealNow();
        return;
      }

      setIsVisible(false);
      setIsReady(true);

      if (safetyTimer === undefined) {
        safetyTimer = window.setTimeout(revealNow, 2500);
      }
    });

    observer.observe(node);

    return () => {
      if (safetyTimer !== undefined) {
        window.clearTimeout(safetyTimer);
      }
      sharedCallbacks.delete(node);
      observer.unobserve(node);
    };
  }, []);

  const sharedProps = {
    className: cn("buzz-reveal", className),
    "data-reveal-ready": isReady ? "true" : undefined,
    "data-reveal": isVisible ? "visible" : "hidden",
    "data-reveal-effect": effect,
    style: {
      "--reveal-delay": `${delay}ms`,
      ...style,
    } as CSSProperties,
    ...props,
  };

  if (as === "li") {
    return (
      <li {...sharedProps} ref={ref as Ref<HTMLLIElement>}>
        {children}
      </li>
    );
  }

  return (
    <div {...sharedProps} ref={ref as Ref<HTMLDivElement>}>
      {children}
    </div>
  );
}
