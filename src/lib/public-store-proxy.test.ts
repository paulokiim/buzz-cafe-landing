import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PUBLIC_ASSET_CACHE_CONTROL,
  canonicalStorefrontRequest,
  proxyPublicStoreRequest,
  publicProxyPath,
} from "./public-store-proxy";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("public store edge proxy", () => {
  it("strips cookies, authorization, and untrusted headers while setting forwarding headers", async () => {
    const fetcher = vi.fn<(request: Request) => Promise<Response>>(
      async () =>
        new Response("ok", {
          headers: {
            "content-type": "text/html",
            "set-cookie": "private=blocked",
          },
        })
    );

    const response = await proxyPublicStoreRequest(
      new Request("https://www.buzzcafe.com.br/loja?utm_source=ig", {
        headers: {
          authorization: "Bearer blocked",
          cookie: "private=value",
          "if-none-match": '"abc"',
          "x-untrusted": "blocked",
        },
      }),
      "/loja",
      {
        fetcher,
        mode: "html",
        upstreamOrigin: "https://buzz-cafe-pdv.p12ulokr.chatgpt.site",
      }
    );

    const upstream = fetcher.mock.calls[0]?.[0] as Request;
    expect(upstream.url).toBe(
      "https://buzz-cafe-pdv.p12ulokr.chatgpt.site/loja?utm_source=ig"
    );
    expect(upstream.headers.get("cookie")).toBeNull();
    expect(upstream.headers.get("authorization")).toBeNull();
    expect(upstream.headers.get("x-untrusted")).toBeNull();
    expect(upstream.headers.get("if-none-match")).toBe('"abc"');
    expect(upstream.headers.get("x-forwarded-host")).toBe("www.buzzcafe.com.br");
    expect(upstream.headers.get("x-forwarded-proto")).toBe("https");
    expect(upstream.headers.get("x-buzz-public-route")).toBe("1");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("allows only the production Sites origin or localhost", async () => {
    const fetcher = vi.fn();
    const response = await proxyPublicStoreRequest(
      new Request("https://www.buzzcafe.com.br/loja"),
      "/loja",
      { fetcher, mode: "html", upstreamOrigin: "https://evil.example" },
    );
    expect(response.status).toBe(502);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not select loopback from an attacker-controlled request hostname", async () => {
    const fetcher = vi.fn<(request: Request) => Promise<Response>>(async () => new Response("ok"));
    await proxyPublicStoreRequest(new Request("http://localhost/loja"), "/loja", { fetcher, mode: "html" });
    expect((fetcher.mock.calls[0]?.[0] as Request).url).toBe("https://buzz-cafe-pdv.p12ulokr.chatgpt.site/loja");
  });

  it("adds restrictive CSP and X-Frame-Options in html mode", async () => {
    const response = await proxyPublicStoreRequest(
      new Request("https://www.buzzcafe.com.br/loja"),
      "/loja",
      {
        fetcher: async () => new Response("<html>Buzz</html>"),
        mode: "html",
      }
    );

    expect(response.headers.get("content-security-policy")).toContain(
      "https://api-pdv.buzzcafe.com.br"
    );
    expect(response.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'none'"
    );
    expect(response.headers.get("x-frame-options")).toBe("DENY");
  });

  it("omits arbitrary query strings in passthrough mode and supplies safe fallback Cache-Control", async () => {
    const fetcher = vi.fn<(request: Request) => Promise<Response>>(
      async () =>
        new Response("asset-bytes", {
          headers: { "content-type": "application/javascript" },
        })
    );

    const hashed = await proxyPublicStoreRequest(
      new Request(
        "https://www.buzzcafe.com.br/loja-assets/assets/main-xyz.js?fbclid=123"
      ),
      "/loja-assets/assets/main-xyz.js",
      { fetcher, mode: "passthrough" }
    );
    expect((fetcher.mock.calls[0]?.[0] as Request).url).toBe(
      "https://buzz-cafe-pdv.p12ulokr.chatgpt.site/loja-assets/assets/main-xyz.js"
    );
    expect(hashed.headers.get("cache-control")).toBe(
      "public, max-age=31536000, immutable"
    );

    const menuAsset = await proxyPublicStoreRequest(
      new Request("https://www.buzzcafe.com.br/menu/combo.webp?v=999"),
      "/menu/combo.webp",
      { fetcher, mode: "passthrough" }
    );
    expect((fetcher.mock.calls[1]?.[0] as Request).url).toBe(
      "https://buzz-cafe-pdv.p12ulokr.chatgpt.site/menu/combo.webp"
    );
    expect(menuAsset.headers.get("cache-control")).toBe(
      "public, max-age=300, s-maxage=300, stale-while-revalidate=60"
    );
  });

  it("caps a day-long upstream Cache-Control for same-name assets but keeps no-store and hashed bundles", async () => {
    const dayLong = "public, max-age=86400, stale-while-revalidate=604800";
    const serve = (path: string, cacheControl: string) =>
      proxyPublicStoreRequest(new Request(`https://www.buzzcafe.com.br${path}`), path, {
        fetcher: async () => new Response("x", { headers: { "cache-control": cacheControl, "content-type": "image/png" } }),
        mode: "passthrough",
      });

    expect((await serve("/menu/iced_latte.png", dayLong)).headers.get("cache-control")).toBe(PUBLIC_ASSET_CACHE_CONTROL);
    expect((await serve("/media/banner.png", dayLong)).headers.get("cache-control")).toBe(PUBLIC_ASSET_CACHE_CONTROL);
    expect((await serve("/menu/private.png", "private, no-store")).headers.get("cache-control")).toBe("private, no-store");
    expect((await serve("/loja-assets/assets/a-1.js", "public, max-age=31536000, immutable")).headers.get("cache-control")).toBe(
      "public, max-age=31536000, immutable"
    );
  });

  it("waits up to 30 s for a cold upstream before giving up", async () => {
    vi.useFakeTimers();
    try {
      let aborted = false;
      const slow = (request: Request) =>
        new Promise<Response>((resolve, reject) => {
          request.signal.addEventListener("abort", () => {
            aborted = true;
            reject(new DOMException("Aborted", "AbortError"));
          });
          setTimeout(() => resolve(new Response("<html>ok</html>", { headers: { "content-type": "text/html" } })), 12_000);
        });
      const pending = proxyPublicStoreRequest(new Request("https://www.buzzcafe.com.br/loja"), "/loja", { fetcher: slow, mode: "html" });
      await vi.advanceTimersByTimeAsync(12_000);
      const response = await pending;
      expect(aborted).toBe(false);
      expect(response.status).toBe(200);
      await expect(response.text()).resolves.toBe("<html>ok</html>");
    } finally {
      vi.useRealTimers();
    }
  });

  it("never serves an old storefront page: a failing upstream answers 502 even after a good fetch", async () => {
    const request = () => new Request("https://www.buzzcafe.com.br/loja?utm_source=ig");
    const good = await proxyPublicStoreRequest(request(), "/loja", {
      fetcher: async () => new Response("<html>loja boa</html>", { headers: { "content-type": "text/html; charset=utf-8" } }),
      mode: "html",
    });
    expect(good.status).toBe(200);
    await good.text();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const hanging = (r: Request) =>
      new Promise<Response>((_resolve, reject) => r.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
    for (const fetcher of [hanging, async () => { throw new TypeError("network down"); }]) {
      const failed = await proxyPublicStoreRequest(request(), "/loja", { fetcher, mode: "html", timeoutMs: 10 });
      expect(failed.status).toBe(502);
      expect(failed.headers.get("x-buzz-stale")).toBeNull();
      expect(failed.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("does not keep stale copies of assets", async () => {
    await proxyPublicStoreRequest(new Request("https://www.buzzcafe.com.br/menu/a.png"), "/menu/a.png", {
      fetcher: async () => new Response("png", { headers: { "content-type": "image/png" } }),
      mode: "passthrough",
    });
    const failed = await proxyPublicStoreRequest(new Request("https://www.buzzcafe.com.br/menu/a.png"), "/menu/a.png", {
      fetcher: async () => { throw new TypeError("down"); },
      mode: "passthrough",
    });
    expect(failed.status).toBe(502);
  });

  it("permits loopback PDV_PUBLIC_UPSTREAM_ORIGIN only on local http in non-production", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("PDV_PUBLIC_UPSTREAM_ORIGIN", "http://127.0.0.1:4173");
    const fetcher = vi.fn<(request: Request) => Promise<Response>>(
      async () => new Response("local-ok")
    );

    const localAllowed = await proxyPublicStoreRequest(
      new Request("http://localhost:3000/loja"),
      "/loja",
      { fetcher, mode: "html" }
    );
    expect(localAllowed.status).toBe(200);
    expect((fetcher.mock.calls[0]?.[0] as Request).url).toBe(
      "http://127.0.0.1:4173/loja"
    );

    const remoteHostBlocked = await proxyPublicStoreRequest(
      new Request("https://www.buzzcafe.com.br/loja"),
      "/loja",
      { fetcher, mode: "html" }
    );
    expect(remoteHostBlocked.status).toBe(502);
    expect(remoteHostBlocked.headers.get("cache-control")).toBe("no-store");
    expect(fetcher).toHaveBeenCalledOnce();

    vi.stubEnv("NODE_ENV", "production");
    const prodLoopbackBlocked = await proxyPublicStoreRequest(
      new Request("http://localhost:3000/loja"),
      "/loja",
      { fetcher, mode: "html" }
    );
    expect(prodLoopbackBlocked.status).toBe(502);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("rewrites same-origin Location headers, normalizes /loja/loja-inicial, and strips external Locations", async () => {
    const fetcher = vi
      .fn<(request: Request) => Promise<Response>>()
      .mockResolvedValueOnce(
        new Response(null, {
          headers: {
            location:
              "https://buzz-cafe-pdv.p12ulokr.chatgpt.site/loja/loja-inicial?utm_source=test",
          },
          status: 308,
        })
      )
      .mockResolvedValueOnce(
        new Response(null, {
          headers: { location: "https://external.example/checkout" },
          status: 302,
        })
      );

    const rewritten = await proxyPublicStoreRequest(
      new Request("https://www.buzzcafe.com.br/loja/loja-inicial"),
      "/loja/loja-inicial",
      { fetcher, mode: "html" }
    );
    expect(rewritten.headers.get("location")).toBe(
      "https://www.buzzcafe.com.br/loja?utm_source=test"
    );

    const external = await proxyPublicStoreRequest(
      new Request("https://www.buzzcafe.com.br/loja"),
      "/loja",
      { fetcher, mode: "html" }
    );
    expect(external.headers.get("location")).toBeNull();
  });

  it("returns 502 no-store on fetcher error or timeout and handles HEAD/304 with null body", async () => {
    const hangingFetcher = vi.fn<(request: Request) => Promise<Response>>(
      (_request) =>
        new Promise((_resolve, reject) => {
          _request.signal.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError"))
          );
        })
    );

    const timedOut = await proxyPublicStoreRequest(
      new Request("https://www.buzzcafe.com.br/loja"),
      "/loja",
      { fetcher: hangingFetcher, mode: "html", timeoutMs: 10 }
    );
    expect(timedOut.status).toBe(502);
    expect(timedOut.headers.get("cache-control")).toBe("no-store");

    const cancelSpy = vi.fn(async () => undefined);
    const stream = new ReadableStream<Uint8Array>({
      cancel: cancelSpy,
      start(controller) {
        controller.enqueue(new TextEncoder().encode("ignored"));
        controller.close();
      },
    });
    const headResponse = await proxyPublicStoreRequest(
      new Request("https://www.buzzcafe.com.br/loja", { method: "HEAD" }),
      "/loja",
      { fetcher: async () => new Response(stream, { status: 200 }), mode: "html" }
    );
    expect(headResponse.status).toBe(200);
    expect(headResponse.body).toBeNull();
    expect(cancelSpy).toHaveBeenCalledOnce();
  });

  it("normalizes canonicalStorefrontRequest apex domain and rejects unknown hosts", () => {
    expect(
      canonicalStorefrontRequest(new Request("https://www.buzzcafe.com.br/loja"))
    ).toBeNull();

    const redirect = canonicalStorefrontRequest(
      new Request("https://buzzcafe.com.br/loja?utm_medium=qr")
    );
    expect(redirect?.status).toBe(308);
    expect(redirect?.headers.get("location")).toBe(
      "https://www.buzzcafe.com.br/loja?utm_medium=qr"
    );

    const badHost = canonicalStorefrontRequest(
      new Request("https://evil.example/loja")
    );
    expect(badHost?.status).toBe(400);
    expect(badHost?.headers.get("cache-control")).toBe("no-store");
  });

  it("encodes safe paths and rejects traversal", () => {
    expect(publicProxyPath("/menu", ["Combos", "vanilla brownie.png"])).toBe(
      "/menu/Combos/vanilla%20brownie.png"
    );
    expect(() => publicProxyPath("/menu", [".."])).toThrow(
      "Caminho público inválido"
    );
    expect(() => publicProxyPath("/menu", ["a/b"])).toThrow(
      "Caminho público inválido"
    );
  });
});
