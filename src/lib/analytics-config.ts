function cleanEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

export type AnalyticsEnv = Record<string, string | undefined>;

export function resolveAnalyticsConfig(env: AnalyticsEnv = process.env) {
  const analyticsConfig = {
    googleTagManagerId: cleanEnvValue(env.NEXT_PUBLIC_GOOGLE_TAG_MANAGER_ID),
    gaMeasurementId: cleanEnvValue(env.NEXT_PUBLIC_GA_MEASUREMENT_ID),
    googleAdsConversionId: cleanEnvValue(
      env.NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID
    ),
    googleAdsConversionLabel: cleanEnvValue(
      env.NEXT_PUBLIC_GOOGLE_ADS_CONVERSION_LABEL
    ),
    metaPixelId: cleanEnvValue(env.NEXT_PUBLIC_META_PIXEL_ID),
  } as const;

  return {
    analyticsConfig,
    shouldLoadDirectGoogleTag:
      !analyticsConfig.googleTagManagerId &&
      Boolean(
        analyticsConfig.gaMeasurementId || analyticsConfig.googleAdsConversionId
      ),
    shouldLoadDirectMetaPixel:
      !analyticsConfig.googleTagManagerId && Boolean(analyticsConfig.metaPixelId),
  };
}

const resolved = resolveAnalyticsConfig();

export const analyticsConfig = resolved.analyticsConfig;
export const shouldLoadDirectGoogleTag = resolved.shouldLoadDirectGoogleTag;
export const shouldLoadDirectMetaPixel = resolved.shouldLoadDirectMetaPixel;

