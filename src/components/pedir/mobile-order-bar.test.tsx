import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MobileOrderBar } from "@/components/pedir/mobile-order-bar";
import { OrderTrackingProvider } from "@/components/pedir/order-tracking-provider";
import { channels } from "@/lib/landing-data";

describe("MobileOrderBar", () => {
  it("shows when scrolled past hero on mobile and hides again when scrolling back up", () => {
    vi.stubGlobal("matchMedia", () => ({
      addEventListener: vi.fn(),
      matches: true,
      removeEventListener: vi.fn(),
    }));

    render(
      <OrderTrackingProvider>
        <MobileOrderBar orderChannels={channels} />
      </OrderTrackingProvider>
    );

    const bar = screen.getByLabelText("Pedido rápido");
    expect(bar).toHaveAttribute("data-visible", "false");
    expect(screen.getByRole("link", { name: "Abrir iFood" })).toHaveAttribute(
      "href",
      channels[0].href
    );
    expect(screen.getByRole("link", { name: "Abrir Keeta" })).toHaveAttribute(
      "href",
      channels[1].href
    );
    expect(screen.getByRole("link", { name: "Abrir 99 Food" })).toHaveAttribute(
      "href",
      channels[2].href
    );

    window.scrollY = 600;
    fireEvent.scroll(window);
    expect(bar).toHaveAttribute("data-visible", "true");

    window.scrollY = 100;
    fireEvent.scroll(window);
    expect(bar).toHaveAttribute("data-visible", "false");
  });

  it("stays hidden on desktop viewports even when scrolled", () => {
    vi.stubGlobal("matchMedia", () => ({
      addEventListener: vi.fn(),
      matches: false,
      removeEventListener: vi.fn(),
    }));

    render(
      <OrderTrackingProvider>
        <MobileOrderBar orderChannels={channels} />
      </OrderTrackingProvider>
    );

    const bar = screen.getByLabelText("Pedido rápido");
    window.scrollY = 900;
    fireEvent.scroll(window);
    expect(bar).toHaveAttribute("data-visible", "false");
  });
});
