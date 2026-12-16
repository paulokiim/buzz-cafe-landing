import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/script", () => ({
  default: ({
    children,
    id,
    src,
    strategy,
  }: {
    children?: React.ReactNode;
    id?: string;
    src?: string;
    strategy?: string;
  }) => (
    <div
      data-script-id={id}
      data-script-src={src ?? ""}
      data-strategy={strategy}
    >
      {children}
    </div>
  ),
}));

import {
  AnalyticsNoScript,
  AnalyticsProviders,
} from "@/components/analytics/analytics-providers";

describe("AnalyticsProviders & AnalyticsNoScript", () => {
  it("loads only GTM with lazyOnload when NEXT_PUBLIC_GOOGLE_TAG_MANAGER_ID is configured", () => {
    const env = {
      NEXT_PUBLIC_GOOGLE_TAG_MANAGER_ID: "GTM-TEST123",
      NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-DIRECT",
      NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID: "AW-DIRECT",
      NEXT_PUBLIC_META_PIXEL_ID: "999888777",
    };

    const { container } = render(<AnalyticsProviders env={env} />);
    const noscriptHtml = renderToStaticMarkup(<AnalyticsNoScript env={env} />);

    const scripts = Array.from(container.querySelectorAll("[data-script-id]"));
    expect(scripts.map((el) => el.getAttribute("data-script-id"))).toEqual([
      "buzz-google-tag-manager",
    ]);
    expect(scripts[0]?.getAttribute("data-strategy")).toBe("lazyOnload");
    expect(scripts[0]?.textContent).toContain("GTM-TEST123");

    expect(noscriptHtml).toContain("https://www.googletagmanager.com/ns.html?id=GTM-TEST123");
    expect(noscriptHtml).not.toContain("999888777");
  });

  it("loads direct gtag stub + lazyOnload scripts and Meta Pixel when GTM is absent", () => {
    const env = {
      NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-DIRECT",
      NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID: "AW-DIRECT",
      NEXT_PUBLIC_META_PIXEL_ID: "999888777",
    };

    const { container } = render(<AnalyticsProviders env={env} />);
    const noscriptHtml = renderToStaticMarkup(<AnalyticsNoScript env={env} />);

    const scripts = Array.from(container.querySelectorAll("[data-script-id]"));
    expect(scripts.map((el) => el.getAttribute("data-script-id"))).toEqual([
      "buzz-google-tag-init",
      "buzz-google-tag-js",
      "buzz-meta-pixel",
    ]);
    expect(scripts[0]?.getAttribute("data-strategy")).toBe("afterInteractive");
    expect(scripts[1]?.getAttribute("data-strategy")).toBe("lazyOnload");
    expect(scripts[1]?.getAttribute("data-script-src")).toBe(
      "https://www.googletagmanager.com/gtag/js?id=G-DIRECT"
    );
    expect(scripts[2]?.getAttribute("data-strategy")).toBe("lazyOnload");
    expect(scripts[2]?.textContent).toContain("999888777");

    expect(noscriptHtml).toContain("https://www.facebook.com/tr?id=999888777&amp;ev=PageView&amp;noscript=1");
  });

  it("renders nothing when no analytics IDs are configured", () => {
    const { container } = render(<AnalyticsProviders env={{}} />);
    expect(container).toBeEmptyDOMElement();
    expect(renderToStaticMarkup(<AnalyticsNoScript env={{}} />)).toBe("");
  });
});
