import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Reveal, resetRevealObserverForTests } from "@/components/pedir/reveal";

describe("Reveal", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetRevealObserverForTests();
  });

  it("keeps an element that starts on screen visible without observing it", () => {
    const observe = vi.fn();
    class MockIntersectionObserver {
      disconnect = vi.fn();
      observe = observe;
      takeRecords = () => [];
      unobserve = vi.fn();
    }
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    rect.mockImplementation(function (this: HTMLElement) {
      const onScreen = this.dataset.testid === "on-screen";
      return { top: onScreen ? 100 : window.innerHeight + 400, bottom: onScreen ? 300 : window.innerHeight + 700 } as DOMRect;
    });

    render(
      <>
        <Reveal data-testid="on-screen">Na tela</Reveal>
        <Reveal data-testid="below">Abaixo</Reveal>
      </>
    );

    expect(screen.getByTestId("on-screen")).toHaveAttribute("data-reveal", "visible");
    expect(observe).toHaveBeenCalledTimes(1);
    expect(observe).toHaveBeenCalledWith(screen.getByTestId("below"));
    vi.unstubAllGlobals();
  });

  it("shares one IntersectionObserver across instances and reveals below-the-fold elements on intersection", () => {
    const observed = new Set<Element>();
    const observeSpy = vi.fn((el: Element) => observed.add(el));
    const unobserveSpy = vi.fn((el: Element) => observed.delete(el));
    let trigger: IntersectionObserverCallback | undefined;
    let instantiations = 0;

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [0.16];
      constructor(callback: IntersectionObserverCallback) {
        instantiations += 1;
        trigger = callback;
      }
      disconnect = vi.fn();
      observe = observeSpy;
      takeRecords = () => [];
      unobserve = unobserveSpy;
    }

    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);

    render(
      <>
        <Reveal data-testid="above">Acima</Reveal>
        <Reveal as="li" data-testid="below" effect="slide-left">
          Abaixo
        </Reveal>
      </>
    );

    const above = screen.getByTestId("above");
    const below = screen.getByTestId("below");

    expect(instantiations).toBe(1);
    expect(observeSpy).toHaveBeenCalledTimes(2);

    act(() => {
      trigger?.(
        [
          { target: above, isIntersecting: true } as unknown as IntersectionObserverEntry,
          { target: below, isIntersecting: false } as unknown as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver
      );
    });

    expect(above).toHaveAttribute("data-reveal", "visible");
    expect(unobserveSpy).toHaveBeenCalledWith(above);

    expect(below).toHaveAttribute("data-reveal", "hidden");
    expect(below).toHaveAttribute("data-reveal-ready", "true");
    expect(below).toHaveAttribute("data-reveal-effect", "slide-left");

    act(() => {
      trigger?.(
        [{ target: below, isIntersecting: true } as unknown as IntersectionObserverEntry],
        {} as IntersectionObserver
      );
    });

    expect(below).toHaveAttribute("data-reveal", "visible");
    expect(unobserveSpy).toHaveBeenCalledWith(below);
  });

  it("reveals hidden elements via safety timer and keeps visible under prefers-reduced-motion", () => {
    vi.useFakeTimers();
    let trigger: IntersectionObserverCallback | undefined;

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [0.16];
      constructor(callback: IntersectionObserverCallback) {
        trigger = callback;
      }
      disconnect = vi.fn();
      observe = vi.fn();
      takeRecords = () => [];
      unobserve = vi.fn();
    }

    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);

    const { rerender } = render(<Reveal data-testid="delayed">Item</Reveal>);
    const delayed = screen.getByTestId("delayed");

    act(() => {
      trigger?.(
        [{ target: delayed, isIntersecting: false } as unknown as IntersectionObserverEntry],
        {} as IntersectionObserver
      );
    });
    expect(delayed).toHaveAttribute("data-reveal", "hidden");

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(delayed).toHaveAttribute("data-reveal", "visible");

    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    rerender(<Reveal data-testid="reduced">Reduzido</Reveal>);
    expect(screen.getByTestId("reduced")).toHaveAttribute(
      "data-reveal",
      "visible"
    );
  });
});
