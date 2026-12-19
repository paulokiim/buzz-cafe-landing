import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createTrackingPayload,
  recordTrackingEvent,
  type TrackingPayload,
} from "@/lib/tracking";

describe("tracking", () => {
  const listeners: Array<EventListener> = [];

  beforeEach(() => {
    vi.spyOn(window.console, "info").mockImplementation(() => undefined);
    vi.spyOn(window.console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    for (const listener of listeners.splice(0)) {
      window.removeEventListener("buzz:tracking", listener);
    }
  });

  it("creates deterministic tracking payloads", () => {
    expect(
      createTrackingPayload(
        "Clique_iFood",
        { channel: "ifood" },
        new Date("2026-06-26T10:00:00.000Z")
      )
    ).toEqual({
      channel: "ifood",
      event: "Clique_iFood",
      page: "pedir-buzz-cafe",
      timestamp: "2026-06-26T10:00:00.000Z",
    });
  });

  it("pushes events to dataLayer and dispatches a custom event without touching localStorage by default", () => {
    const listener = vi.fn();
    listeners.push(listener);
    window.addEventListener("buzz:tracking", listener);
    const setItemSpy = vi.spyOn(window.localStorage, "setItem");

    const payload = recordTrackingEvent(
      "Clique_Keeta",
      { channel: "keeta" },
      {
        now: new Date("2026-06-26T11:00:00.000Z"),
        targetWindow: window,
      }
    );

    expect(window.dataLayer).toEqual([payload]);
    expect(listener).toHaveBeenCalledOnce();
    expect((listener.mock.calls[0]?.[0] as CustomEvent<TrackingPayload>).detail)
      .toEqual(payload);
    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it("enriches events with campaign params and forwards clicks to GA and Meta without duplicating PageView", () => {
    const gtag = vi.fn();
    const fbq = vi.fn();
    window.gtag = gtag;
    window.fbq = fbq;
    window.history.pushState(
      {},
      "",
      "/?utm_source=instagram&utm_medium=social&utm_campaign=julho_delivery&utm_content=story_01&utm_term=cafe&utm_region=bras"
    );

    recordTrackingEvent(
      "PageView",
      { source: "next" },
      { googleTagManagerId: undefined, targetWindow: window }
    );
    expect(gtag).not.toHaveBeenCalled();
    expect(fbq).not.toHaveBeenCalled();

    const payload = recordTrackingEvent(
      "Clique_iFood",
      {
        channel: "ifood",
        destinationConfigured: true,
        source: "next",
      },
      {
        googleTagManagerId: undefined,
        now: new Date("2026-06-26T12:00:00.000Z"),
        targetWindow: window,
      }
    );

    expect(payload).toMatchObject({
      pagePath:
        "/?utm_source=instagram&utm_medium=social&utm_campaign=julho_delivery&utm_content=story_01&utm_term=cafe&utm_region=bras",
      utmCampaign: "julho_delivery",
      utmContent: "story_01",
      utmMedium: "social",
      utmRegion: "bras",
      utmSource: "instagram",
      utmTerm: "cafe",
    });
    expect(gtag).toHaveBeenCalledWith(
      "event",
      "order_channel_click",
      expect.objectContaining({
        channel: "ifood",
        destination_configured: true,
        event_category: "landing_engagement",
        utm_campaign: "julho_delivery",
        utm_region: "bras",
        utm_source: "instagram",
      })
    );
    expect(fbq).toHaveBeenCalledWith(
      "trackCustom",
      "OrderChannelClick",
      expect.objectContaining({
        channel: "ifood",
        destination_configured: true,
        page_name: "pedir-buzz-cafe",
      })
    );
  });

  it("forwards WhatsApp clicks to both GA (whatsapp_click) and Meta (Contact)", () => {
    const gtag = vi.fn();
    const fbq = vi.fn();
    window.gtag = gtag;
    window.fbq = fbq;

    recordTrackingEvent(
      "Clique_WhatsApp",
      {
        channel: "whatsapp",
        destinationConfigured: true,
        source: "next",
      },
      { googleTagManagerId: undefined, targetWindow: window }
    );

    expect(gtag).toHaveBeenCalledWith(
      "event",
      "whatsapp_click",
      expect.objectContaining({
        channel: "whatsapp",
        page_name: "pedir-buzz-cafe",
      })
    );
    expect(fbq).toHaveBeenCalledWith(
      "track",
      "Contact",
      expect.objectContaining({
        channel: "whatsapp",
        page_name: "pedir-buzz-cafe",
      })
    );
  });

  it("never throws when third-party gtag or fbq fails", () => {
    window.gtag = () => {
      throw new Error("gtag blocked");
    };
    window.fbq = () => {
      throw new Error("fbq blocked");
    };

    const payload = recordTrackingEvent(
      "Clique_iFood",
      { channel: "ifood", destinationConfigured: true, source: "next" },
      { googleTagManagerId: undefined, targetWindow: window }
    );

    expect(payload.event).toBe("Clique_iFood");
    expect(window.dataLayer).toHaveLength(1);
  });

  it("leaves vendor click forwarding to GTM when GTM is configured", () => {
    const gtag = vi.fn();
    const fbq = vi.fn();
    window.gtag = gtag;
    window.fbq = fbq;

    const payload = recordTrackingEvent(
      "Clique_99Food",
      {
        channel: "99food",
        destinationConfigured: true,
        source: "next",
      },
      {
        googleTagManagerId: "GTM-ABC123",
        now: new Date("2026-06-26T13:00:00.000Z"),
        targetWindow: window,
      }
    );

    expect(window.dataLayer).toContain(payload);
    expect(gtag).not.toHaveBeenCalled();
    expect(fbq).not.toHaveBeenCalled();
  });

  it("supports opt-in history persistence and tolerates corrupt JSON or storage quota errors", () => {
    recordTrackingEvent("PageView", { source: "next" }, { maxHistory: 2, persist: true });
    recordTrackingEvent(
      "Clique_iFood",
      { channel: "ifood" },
      { maxHistory: 2, persist: true }
    );
    recordTrackingEvent(
      "Clique_99Food",
      { channel: "99food" },
      { maxHistory: 2, persist: true }
    );

    const history = JSON.parse(
      window.localStorage.getItem("buzzCafeEvents") ?? "[]"
    ) as TrackingPayload[];
    expect(history.map((event) => event.event)).toEqual([
      "Clique_iFood",
      "Clique_99Food",
    ]);

    window.localStorage.setItem("buzzCafeEvents", "{broken-json");
    expect(() =>
      recordTrackingEvent("Clique_Keeta", { channel: "keeta" }, { persist: true })
    ).not.toThrow();

    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() =>
      recordTrackingEvent("Clique_iFood", { channel: "ifood" }, { persist: true })
    ).not.toThrow();
  });

  it("returns payload safely during SSR when window is undefined", () => {
    vi.stubGlobal("window", undefined);

    const payload = recordTrackingEvent(
      "PageView",
      { source: "next" },
      { now: new Date("2026-06-26T14:00:00.000Z") }
    );

    expect(payload).toEqual({
      event: "PageView",
      page: "pedir-buzz-cafe",
      source: "next",
      timestamp: "2026-06-26T14:00:00.000Z",
    });
  });
});
