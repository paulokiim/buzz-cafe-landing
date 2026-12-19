import type {
  ChannelKey,
  TrackingEventName,
  TrackingSource,
} from "@/lib/landing-data";
import { analyticsConfig } from "@/lib/analytics-config";

export type TrackingDetails = {
  destinationConfigured?: boolean | undefined;
  source?: TrackingSource | undefined;
  channel?: ChannelKey | "whatsapp" | undefined;
};

export type TrackingCampaignDetails = {
  pagePath?: string | undefined;
  pageUrl?: string | undefined;
  referrer?: string | undefined;
  utmCampaign?: string | undefined;
  utmContent?: string | undefined;
  utmMedium?: string | undefined;
  utmRegion?: string | undefined;
  utmSource?: string | undefined;
  utmTerm?: string | undefined;
};

export type TrackingPayload = {
  event: TrackingEventName;
  page: "pedir-buzz-cafe";
  timestamp: string;
} & TrackingDetails &
  TrackingCampaignDetails;

export type RecordTrackingOptions = {
  googleTagManagerId?: string | undefined;
  maxHistory?: number | undefined;
  now?: Date | undefined;
  persist?: boolean | undefined;
  storageKey?: string | undefined;
  targetWindow?: TrackingWindow | undefined;
};

declare global {
  interface Window {
    dataLayer?: Array<TrackingPayload | Record<string, unknown>>;
    fbq?: MetaPixelFunction;
    gtag?: GoogleTagFunction;
  }
}

const DEFAULT_STORAGE_KEY = "buzzCafeEvents";
const DEFAULT_MAX_HISTORY = 30;
const UTM_PARAM_MAP = {
  utm_campaign: "utmCampaign",
  utm_content: "utmContent",
  utm_medium: "utmMedium",
  utm_region: "utmRegion",
  utm_source: "utmSource",
  utm_term: "utmTerm",
} as const;

type TrackingWindow = Window & typeof globalThis;
type GoogleTagFunction = (
  command: "event",
  eventName: string,
  params?: Record<string, string | number | boolean | undefined>
) => void;
type MetaPixelFunction = (
  command: "track" | "trackCustom",
  eventName: string,
  params?: Record<string, string | number | boolean | undefined>
) => void;

export function createTrackingPayload(
  eventName: TrackingEventName,
  details: TrackingDetails = {},
  now = new Date()
): TrackingPayload {
  return {
    event: eventName,
    page: "pedir-buzz-cafe",
    timestamp: now.toISOString(),
    ...details,
  };
}

export function recordTrackingEvent(
  eventName: TrackingEventName,
  details: TrackingDetails = {},
  options: RecordTrackingOptions = {}
): TrackingPayload {
  const targetWindow =
    options.targetWindow ?? (typeof window === "undefined" ? undefined : window);
  const eventPayload = {
    ...createTrackingPayload(eventName, details, options.now),
    ...(targetWindow ? getTrackingContext(targetWindow) : {}),
  };

  if (!targetWindow) {
    return eventPayload;
  }

  targetWindow.dataLayer = targetWindow.dataLayer ?? [];
  targetWindow.dataLayer.push(eventPayload);
  targetWindow.dispatchEvent(
    new targetWindow.CustomEvent("buzz:tracking", { detail: eventPayload })
  );

  if (options.persist) {
    persistTrackingEvent(targetWindow, eventPayload, {
      maxHistory: options.maxHistory ?? DEFAULT_MAX_HISTORY,
      storageKey: options.storageKey ?? DEFAULT_STORAGE_KEY,
    });
  }

  if (process.env.NODE_ENV !== "production") {
    targetWindow.console.info("[Buzz Cafe tracking]", eventPayload);
  }

  const gtmId =
    "googleTagManagerId" in options
      ? options.googleTagManagerId
      : analyticsConfig.googleTagManagerId;

  sendToGoogleAnalytics(targetWindow, eventPayload, gtmId);
  sendToMetaPixel(targetWindow, eventPayload, gtmId);

  return eventPayload;
}

function getTrackingContext(
  targetWindow: TrackingWindow
): TrackingCampaignDetails {
  const currentUrl = new URL(targetWindow.location.href);
  const campaignDetails: TrackingCampaignDetails = {
    pagePath: `${currentUrl.pathname}${currentUrl.search}`,
    pageUrl: currentUrl.href,
  };
  const referrer = targetWindow.document.referrer;

  if (referrer) {
    campaignDetails.referrer = referrer;
  }

  for (const [paramName, payloadKey] of Object.entries(UTM_PARAM_MAP)) {
    const paramValue = currentUrl.searchParams.get(paramName)?.trim();

    if (paramValue) {
      campaignDetails[payloadKey] = paramValue;
    }
  }

  return campaignDetails;
}

function sendToGoogleAnalytics(
  targetWindow: TrackingWindow,
  eventPayload: TrackingPayload,
  googleTagManagerId?: string
) {
  if (
    googleTagManagerId ||
    !targetWindow.gtag ||
    eventPayload.event === "PageView"
  ) {
    return;
  }

  try {
    targetWindow.gtag("event", toGoogleAnalyticsEventName(eventPayload), {
      ...compactAnalyticsProperties({
        channel: eventPayload.channel,
        destination_configured: eventPayload.destinationConfigured,
        event_category: "landing_engagement",
        event_label: eventPayload.channel ?? eventPayload.event,
        page_name: eventPayload.page,
        page_path: eventPayload.pagePath,
        referrer: eventPayload.referrer,
        source: eventPayload.source,
        utm_campaign: eventPayload.utmCampaign,
        utm_content: eventPayload.utmContent,
        utm_medium: eventPayload.utmMedium,
        utm_region: eventPayload.utmRegion,
        utm_source: eventPayload.utmSource,
        utm_term: eventPayload.utmTerm,
      }),
    });
  } catch {
    // Tracking failures must never block order channel navigation.
  }
}

function sendToMetaPixel(
  targetWindow: TrackingWindow,
  eventPayload: TrackingPayload,
  googleTagManagerId?: string
) {
  if (
    googleTagManagerId ||
    !targetWindow.fbq ||
    eventPayload.event === "PageView"
  ) {
    return;
  }

  try {
    if (eventPayload.event === "Clique_WhatsApp") {
      targetWindow.fbq("track", "Contact", {
        channel: "whatsapp",
        page_name: eventPayload.page,
        source: eventPayload.source,
      });
      return;
    }

    targetWindow.fbq("trackCustom", "OrderChannelClick", {
      channel: eventPayload.channel,
      destination_configured: eventPayload.destinationConfigured,
      page_name: eventPayload.page,
      source: eventPayload.source,
    });
  } catch {
    // Tracking failures must never block order channel navigation.
  }
}

function compactAnalyticsProperties<
  T extends Record<string, string | number | boolean | undefined>,
>(properties: T) {
  return Object.fromEntries(
    Object.entries(properties).filter(([, value]) => value !== undefined)
  ) as Record<string, string | number | boolean>;
}

function toGoogleAnalyticsEventName(eventPayload: TrackingPayload) {
  if (eventPayload.event === "Clique_WhatsApp") {
    return "whatsapp_click";
  }

  return "order_channel_click";
}

function persistTrackingEvent(
  targetWindow: TrackingWindow,
  eventPayload: TrackingPayload,
  options: { maxHistory: number; storageKey: string }
) {
  try {
    const rawHistory = targetWindow.localStorage.getItem(options.storageKey);
    const parsedHistory: unknown = rawHistory ? JSON.parse(rawHistory) : [];
    const history = Array.isArray(parsedHistory) ? parsedHistory : [];
    history.push(eventPayload);
    targetWindow.localStorage.setItem(
      options.storageKey,
      JSON.stringify(history.slice(-options.maxHistory))
    );
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      targetWindow.console.warn(
        "[Buzz Cafe tracking] localStorage indisponível",
        error
      );
    }
  }
}
