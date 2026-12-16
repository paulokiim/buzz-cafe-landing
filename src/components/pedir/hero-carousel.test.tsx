import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HeroCarousel } from "@/components/pedir/hero-carousel";
import { OrderTrackingProvider } from "@/components/pedir/order-tracking-provider";
import {
  HERO_SEO_TITLE,
  heroActions,
  heroSlides,
} from "@/lib/landing-data";

describe("HeroCarousel", () => {
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    Object.defineProperty(navigator, "connection", {
      configurable: true,
      value: undefined,
    });
  });

  it("mounts only active + next slide initially, keeps h1 DOM stable across transitions, and wraps around", () => {
    vi.useFakeTimers();

    const { container } = render(
      <OrderTrackingProvider>
        <HeroCarousel actions={heroActions} slides={heroSlides} />
      </OrderTrackingProvider>
    );

    const h1Before = screen.getByRole("heading", {
      level: 1,
      name: HERO_SEO_TITLE,
    });
    expect(screen.getByText(heroSlides[0].title)).toBeInTheDocument();

    const heroImages = container.querySelectorAll("section img.buzz-hero-carousel-image");
    expect(heroImages).toHaveLength(2);
    expect(heroImages[0]).toHaveAttribute("src", heroSlides[0].image.src);
    expect(heroImages[0]).toHaveAttribute("fetchpriority", "high");
    expect(heroImages[1]).toHaveAttribute("src", heroSlides[1].image.src);

    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(screen.getByText(heroSlides[0].title)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByText(heroSlides[1].title)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: HERO_SEO_TITLE })
    ).toBe(h1Before);

    for (let i = 1; i < heroSlides.length; i++) {
      act(() => {
        vi.advanceTimersByTime(3000);
      });
    }
    expect(screen.getByText(heroSlides[0].title)).toBeInTheDocument();
  });

  it("pauses on hover/focus and hidden visibility, and resumes on leave/visible", () => {
    vi.useFakeTimers();

    render(
      <OrderTrackingProvider>
        <HeroCarousel actions={heroActions} slides={heroSlides} />
      </OrderTrackingProvider>
    );

    const section = screen.getByRole("heading", { level: 1 }).closest("section")!;

    fireEvent.mouseEnter(section);
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByText(heroSlides[0].title)).toBeInTheDocument();

    fireEvent.mouseLeave(section);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText(heroSlides[1].title)).toBeInTheDocument();

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    fireEvent(document, new Event("visibilitychange"));
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByText(heroSlides[1].title)).toBeInTheDocument();

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    fireEvent(document, new Event("visibilitychange"));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText(heroSlides[2].title)).toBeInTheDocument();
  });

  it("honors Save-Data by loading a single mobile image and pausing auto-advance", () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "connection", {
      configurable: true,
      value: { saveData: true },
    });

    const { container } = render(
      <OrderTrackingProvider>
        <HeroCarousel actions={heroActions} slides={heroSlides} />
      </OrderTrackingProvider>
    );

    const section = screen.getByRole("heading", { level: 1 }).closest("section");
    expect(section).toHaveAttribute("data-save-data", "true");

    const heroImages = container.querySelectorAll("section img.buzz-hero-carousel-image");
    expect(heroImages).toHaveLength(1);
    expect(heroImages[0]).toHaveAttribute("src", heroSlides[0].image.mobileSrc);
    expect(heroImages[0]).not.toHaveAttribute("srcset");

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByText(heroSlides[0].title)).toBeInTheDocument();
  });

  it("respects prefers-reduced-motion and handles empty slides safely", () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));

    const { container, rerender } = render(
      <OrderTrackingProvider>
        <HeroCarousel actions={heroActions} slides={heroSlides} />
      </OrderTrackingProvider>
    );

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByText(heroSlides[0].title)).toBeInTheDocument();

    rerender(
      <OrderTrackingProvider>
        <HeroCarousel actions={heroActions} slides={[]} />
      </OrderTrackingProvider>
    );
    expect(container.querySelector("section")).toBeNull();
  });
});
