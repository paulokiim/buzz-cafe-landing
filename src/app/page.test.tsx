import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import HomePage from "@/app/page";
import {
  HERO_SEO_TITLE,
  OUTBOUND_ORDER_UTMS,
  channels,
} from "@/lib/landing-data";

describe("HomePage", () => {
  it("renders the complete order page, outbound UTM links, JSON-LD schemas, and records PageView on mount", () => {
    const { container } = render(<HomePage />);

    expect(
      screen.getByRole("heading", { level: 1, name: HERO_SEO_TITLE })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Printou, mandou, ganhou!",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Café, doces e salgados perto do Pari",
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/Rua Xavantes, 819 - Brás/i)).toBeInTheDocument();
    expect(screen.getByText("O Buzz Café fica no Brás?")).toBeInTheDocument();

    for (const channel of channels) {
      const links = screen.getAllByRole("link", { name: channel.actionLabel });
      expect(links).toHaveLength(2);
      for (const link of links) {
        const url = new URL(link.getAttribute("href") ?? "");

        expect(Object.fromEntries(url.searchParams)).toMatchObject({
          ...OUTBOUND_ORDER_UTMS,
          utm_content: channel.key,
        });
      }
    }

    const scripts = Array.from(
      container.querySelectorAll('script[type="application/ld+json"]')
    );
    expect(scripts).toHaveLength(2);
    const schemas = scripts.map((node) => JSON.parse(node.textContent ?? "{}"));
    expect(schemas[0]).toMatchObject({
      "@type": "CafeOrCoffeeShop",
      name: "Buzz Café",
      url: "https://www.buzzcafe.com.br/",
    });
    expect(schemas[1]).toMatchObject({
      "@type": "FAQPage",
    });

    const pageViews =
      window.dataLayer?.filter((event) => event.event === "PageView") ?? [];
    expect(pageViews).toHaveLength(1);
    expect(pageViews[0]).toMatchObject({
      event: "PageView",
      page: "pedir-buzz-cafe",
      source: "next",
    });
  });
});
