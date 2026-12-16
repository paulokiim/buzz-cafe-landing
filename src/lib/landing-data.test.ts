import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import sitemap from "@/app/sitemap";
import {
  ASSET_BASE_PATH,
  CHANNEL_KEYS,
  OUTBOUND_ORDER_UTMS,
  type ImageAsset,
  cafeJsonLd,
  channels,
  faqItems,
  faqJsonLd,
  fallbackChannelLinks,
  heroActions,
  heroSlides,
  menuItems,
  resolveChannelLinks,
} from "@/lib/landing-data";
import { SITE_ORIGIN } from "@/lib/site-config";

const PUBLIC_DIR = resolve(process.cwd(), "public");

function imageUrls(image: ImageAsset): string[] {
  return image.mobileSrc ? [image.src, image.mobileSrc] : [image.src];
}

function assertPublicAssetExists(assetPath: string) {
  const relativePath = assetPath.startsWith(SITE_ORIGIN)
    ? assetPath.slice(SITE_ORIGIN.length)
    : assetPath;
  const diskPath = resolve(PUBLIC_DIR, relativePath.replace(/^\/+/, ""));
  expect(existsSync(diskPath), `Missing public asset: ${relativePath}`).toBe(
    true
  );
}

describe("landing data contract", () => {
  it("resolves default store deep links with tracking UTMs when env vars are unset", () => {
    expect(channels.map((channel) => channel.key)).toEqual(CHANNEL_KEYS);
    expect(heroActions.map((channel) => channel.key)).toEqual(CHANNEL_KEYS);

    for (const channel of channels) {
      const url = new URL(channel.href);
      const fallbackUrl = new URL(fallbackChannelLinks[channel.key]);

      expect(`${url.origin}${url.pathname}`).toBe(
        `${fallbackUrl.origin}${fallbackUrl.pathname}`
      );
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        ...OUTBOUND_ORDER_UTMS,
        utm_content: channel.key,
      });
    }
  });

  it("resolves env channel overrides, prioritizes primary vars, normalizes protocols, and ignores whitespace", () => {
    const resolved = resolveChannelLinks({
      IFOOD_LINK: "custom.ifood.test/loja/buzz?foo=bar",
      NEXT_PUBLIC_BUZZ_IFOOD_URL: "https://ignored.ifood.test/fallback",
      NEXT_PUBLIC_BUZZ_KEETA_URL: "custom.keeta.test/store-1",
      NINE_NINE_FOOD_LINK: "   ",
      NEXT_PUBLIC_BUZZ_99FOOD_URL: "http://legacy.99food.test/menu",
    });

    const ifood = new URL(resolved.ifood);
    expect(ifood.protocol).toBe("https:");
    expect(ifood.origin).toBe("https://custom.ifood.test");
    expect(ifood.pathname).toBe("/loja/buzz");
    expect(ifood.searchParams.get("foo")).toBe("bar");
    expect(ifood.searchParams.get("utm_content")).toBe("ifood");
    expect(ifood.searchParams.get("utm_source")).toBe(
      OUTBOUND_ORDER_UTMS.utm_source
    );

    const keeta = new URL(resolved.keeta);
    expect(keeta.origin).toBe("https://custom.keeta.test");
    expect(keeta.pathname).toBe("/store-1");
    expect(keeta.searchParams.get("utm_content")).toBe("keeta");

    const food99 = new URL(resolved["99food"]);
    expect(food99.protocol).toBe("http:");
    expect(food99.origin).toBe("http://legacy.99food.test");
    expect(food99.pathname).toBe("/menu");
    expect(food99.searchParams.get("utm_content")).toBe("99food");

    const fallback = resolveChannelLinks({
      IFOOD_LINK: "  ",
      KEETA_LINK: "",
      NINE_NINE_FOOD_LINK: "   ",
    });
    expect(new URL(fallback["99food"]).origin).toBe(
      new URL(fallbackChannelLinks["99food"]).origin
    );
  });

  it("ensures every image referenced in data, components, JSON-LD, and sitemap exists on disk in public/", () => {
    const referencedAssets = new Set<string>([
      `${ASSET_BASE_PATH}/brand-logo-header-transparent.webp`,
      `${ASSET_BASE_PATH}/whatsapp-logo.svg`,
      ...channels.flatMap((c) => [
        c.logo.src,
        c.buttonLogo.src,
        c.mobileLogo.src,
      ]),
      ...menuItems.flatMap((item) => imageUrls(item.image)),
      ...heroSlides.flatMap((slide) => imageUrls(slide.image)),
      ...cafeJsonLd.image,
      cafeJsonLd.logo,
      ...(sitemap()[0]?.images ?? []),
    ]);

    for (const assetPath of referencedAssets) {
      assertPublicAssetExists(assetPath);
      expect(assetPath).not.toMatch(/\.png$/i);
      expect(assetPath).not.toContain("99-food-logo.jpg");
    }
  });

  it("publishes valid local business and FAQ structured data", () => {
    expect(cafeJsonLd).toMatchObject({
      "@type": "CafeOrCoffeeShop",
      "@id": "https://www.buzzcafe.com.br/#buzz-cafe",
      name: "Buzz Café",
      telephone: "+5511917992193",
      url: "https://www.buzzcafe.com.br/",
    });
    expect(cafeJsonLd.areaServed.map((area) => area.name)).toEqual([
      "Brás, São Paulo",
      "Pari, São Paulo",
    ]);
    expect(faqJsonLd["@type"]).toBe("FAQPage");
    expect(faqJsonLd.mainEntity).toHaveLength(faqItems.length);
  });
});
