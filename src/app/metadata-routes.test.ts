import { describe, expect, it } from "vitest";

import robots, { dynamic as robotsDynamic } from "@/app/robots";
import sitemap, { dynamic as sitemapDynamic } from "@/app/sitemap";

describe("metadata routes", () => {
  it("forces static generation for robots and sitemap", () => {
    expect(robotsDynamic).toBe("force-static");
    expect(sitemapDynamic).toBe("force-static");
  });

  it("allows crawlers and points them to the canonical sitemap", () => {
    expect(robots()).toMatchObject({
      rules: {
        userAgent: "*",
        allow: "/",
      },
      sitemap: "https://www.buzzcafe.com.br/sitemap.xml",
      host: "https://www.buzzcafe.com.br",
    });
  });

  it("publishes canonical routes and optimized WebP images in the sitemap", () => {
    expect(sitemap()).toEqual([
      {
        url: "https://www.buzzcafe.com.br/",
        lastModified: "2026-07-08",
        changeFrequency: "weekly",
        priority: 1,
        images: [
          "https://www.buzzcafe.com.br/pedir-assets/hero-desktop.webp",
          "https://www.buzzcafe.com.br/pedir-assets/combos/manha_leve.webp",
          "https://www.buzzcafe.com.br/pedir-assets/combos/caramelo_jamon.webp",
          "https://www.buzzcafe.com.br/pedir-assets/combos/matcha_crunch_single.webp",
        ],
      },
      {
        url: "https://www.buzzcafe.com.br/loja",
        lastModified: "2026-07-08",
        changeFrequency: "daily",
        priority: 0.9,
      },
    ]);
  });
});
