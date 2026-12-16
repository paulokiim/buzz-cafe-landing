import { describe, expect, it } from "vitest";

import { resolveAnalyticsConfig } from "@/lib/analytics-config";

describe("analytics config", () => {
  it("trims configured analytics ids and normalizes whitespace-only values to undefined", () => {
    const resolved = resolveAnalyticsConfig({
      NEXT_PUBLIC_GOOGLE_TAG_MANAGER_ID: " GTM-ABC123 ",
      NEXT_PUBLIC_GA_MEASUREMENT_ID: "   ",
      NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID: "",
      NEXT_PUBLIC_META_PIXEL_ID: " 123456789 ",
    });

    expect(resolved.analyticsConfig).toEqual({
      gaMeasurementId: undefined,
      googleAdsConversionId: undefined,
      googleAdsConversionLabel: undefined,
      googleTagManagerId: "GTM-ABC123",
      metaPixelId: "123456789",
    });
  });

  it("loads direct Google tag for GA4 or Google Ads only when GTM is not configured", () => {
    expect(
      resolveAnalyticsConfig({
        NEXT_PUBLIC_GOOGLE_TAG_MANAGER_ID: "GTM-ABC123",
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-XYZ987",
        NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID: "AW-111222",
      }).shouldLoadDirectGoogleTag
    ).toBe(false);

    expect(
      resolveAnalyticsConfig({
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-XYZ987",
      }).shouldLoadDirectGoogleTag
    ).toBe(true);

    expect(
      resolveAnalyticsConfig({
        NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID: "AW-111222",
      }).shouldLoadDirectGoogleTag
    ).toBe(true);

    expect(
      resolveAnalyticsConfig({
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "   ",
      }).shouldLoadDirectGoogleTag
    ).toBe(false);
  });

  it("loads direct Meta Pixel only when GTM is not configured", () => {
    expect(
      resolveAnalyticsConfig({
        NEXT_PUBLIC_GOOGLE_TAG_MANAGER_ID: "GTM-ABC123",
        NEXT_PUBLIC_META_PIXEL_ID: "123456789",
      }).shouldLoadDirectMetaPixel
    ).toBe(false);

    expect(
      resolveAnalyticsConfig({
        NEXT_PUBLIC_META_PIXEL_ID: "123456789",
      }).shouldLoadDirectMetaPixel
    ).toBe(true);
  });
});
