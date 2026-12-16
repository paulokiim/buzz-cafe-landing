import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ImageCarousel } from "@/components/pedir/image-carousel";
import { menuItems } from "@/lib/landing-data";

describe("ImageCarousel", () => {
  const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
  let scrollCalls: Array<{ element: Element; options: unknown }>;

  beforeEach(() => {
    scrollCalls = [];
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: function (this: Element, options?: ScrollIntoViewOptions) {
        scrollCalls.push({ element: this, options });
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: originalScrollIntoView,
    });
  });

  it("navigates forward, backward, and via dots scrolling the exact target slide lazily", async () => {
    const user = userEvent.setup();

    render(<ImageCarousel items={menuItems} />);

    const images = screen.getAllByRole("img");
    expect(images).toHaveLength(menuItems.length);
    for (const img of images) {
      expect(img).toHaveAttribute("loading", "lazy");
    }

    const prevButton = screen.getByRole("button", { name: "Imagem anterior" });
    const nextButton = screen.getByRole("button", { name: "Próxima imagem" });
    expect(prevButton).toBeDisabled();
    expect(nextButton).toBeEnabled();

    await user.click(nextButton);
    expect(scrollCalls).toHaveLength(1);
    expect(scrollCalls[0]?.element).toBe(
      screen.getByTestId("image-carousel-slide-1")
    );
    expect(scrollCalls[0]?.options).toEqual({
      behavior: "smooth",
      block: "nearest",
      inline: "start",
    });
    expect(
      screen.getByRole("button", { name: "Mostrar Caramelo Jamon" })
    ).toHaveAttribute("aria-current", "true");
    expect(prevButton).toBeEnabled();

    await user.click(prevButton);
    expect(scrollCalls).toHaveLength(2);
    expect(scrollCalls[1]?.element).toBe(
      screen.getByTestId("image-carousel-slide-0")
    );
    expect(prevButton).toBeDisabled();

    await user.click(
      screen.getByRole("button", { name: "Mostrar Dupla Gelada" })
    );
    expect(scrollCalls[2]?.element).toBe(
      screen.getByTestId("image-carousel-slide-4")
    );
    expect(nextButton).toBeDisabled();
  });

  it("syncs active slide via IntersectionObserver without reading layout on scroll", () => {
    let observerCallback: IntersectionObserverCallback | undefined;

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [0.6];
      constructor(callback: IntersectionObserverCallback) {
        observerCallback = callback;
      }
      disconnect = vi.fn();
      observe = vi.fn();
      takeRecords = () => [];
      unobserve = vi.fn();
    }

    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);

    render(<ImageCarousel items={menuItems} />);

    const thirdSlide = screen.getByTestId("image-carousel-slide-2");
    act(() => {
      observerCallback?.(
        [
          {
            isIntersecting: true,
            intersectionRatio: 0.9,
            target: thirdSlide,
          } as unknown as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver
      );
    });

    expect(
      screen.getByRole("button", { name: "Mostrar Matcha Crunch" })
    ).toHaveAttribute("aria-current", "true");
    expect(
      screen.getByRole("button", { name: "Imagem anterior" })
    ).toBeEnabled();
  });

  it("falls back to rAF-throttled scroll detection when IntersectionObserver is unavailable", () => {
    vi.useFakeTimers();
    vi.stubGlobal("IntersectionObserver", undefined);

    render(<ImageCarousel items={menuItems} />);

    const track = screen.getByTestId("image-carousel-track");
    mockRect(track, { left: 0 });
    mockRect(screen.getByTestId("image-carousel-slide-0"), { left: -320 });
    mockRect(screen.getByTestId("image-carousel-slide-1"), { left: 0 });
    mockRect(screen.getByTestId("image-carousel-slide-2"), { left: 320 });
    mockRect(screen.getByTestId("image-carousel-slide-3"), { left: 640 });
    mockRect(screen.getByTestId("image-carousel-slide-4"), { left: 960 });

    fireEvent.scroll(track);
    act(() => {
      vi.advanceTimersByTime(20);
    });

    expect(
      screen.getByRole("button", { name: "Mostrar Caramelo Jamon" })
    ).toHaveAttribute("aria-current", "true");
  });
});

function mockRect(element: HTMLElement, rect: Pick<DOMRect, "left">) {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
    bottom: 0,
    height: 0,
    left: rect.left,
    right: 0,
    top: 0,
    width: 0,
    x: rect.left,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
}
