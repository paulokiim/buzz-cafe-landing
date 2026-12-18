import { afterEach, describe, expect, it, vi } from "vitest";

import {
  GET as getPublicApi,
  HEAD as headPublicApi,
  OPTIONS as optionsPublicApi,
  POST as postPublicApi,
} from "@/app/api/public/[...path]/route";
import {
  GET as getStoreAsset,
  HEAD as headStoreAsset,
} from "@/app/loja-assets/[...path]/route";
import {
  GET as getStoreAlias,
  HEAD as headStoreAlias,
} from "@/app/loja/[storeSlug]/route";
import { GET as getStore, HEAD as headStore } from "@/app/loja/route";
import {
  GET as getPublicMedia,
  HEAD as headPublicMedia,
} from "@/app/media/[...path]/route";
import {
  GET as getMenuImage,
  HEAD as headMenuImage,
} from "@/app/menu/[...path]/route";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function streamWithCancelSpy(contentType: string) {
  const cancel = vi.fn(async () => undefined);
  const body = new ReadableStream<Uint8Array>({
    cancel,
    start(controller) {
      controller.enqueue(new TextEncoder().encode("<html>PDV shell</html>"));
      controller.close();
    },
  });
  return {
    cancel,
    response: new Response(body, { headers: { "content-type": contentType } }),
  };
}

describe("public storefront routes", () => {
  it("keeps the primary store on www and proxies GET and HEAD to the Sites frontend", async () => {
    const upstream = vi.fn<(request: Request) => Promise<Response>>(
      async () =>
        new Response("<html>Buzz</html>", {
          headers: { "content-type": "text/html; charset=utf-8" },
        })
    );
    vi.stubGlobal("fetch", upstream);

    const response = await getStore(
      new Request("https://www.buzzcafe.com.br/loja?utm_source=meta")
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<html>Buzz</html>");
    expect((upstream.mock.calls[0]?.[0] as Request).url).toBe(
      "https://buzz-cafe-pdv.p12ulokr.chatgpt.site/loja?utm_source=meta"
    );

    const headResponse = await headStore(
      new Request("https://www.buzzcafe.com.br/loja", { method: "HEAD" })
    );
    expect(headResponse.status).toBe(200);
    expect(headResponse.body).toBeNull();
  });

  it("normalizes the apex domain to the canonical www URL with cacheable 308 and preserves query params", async () => {
    const response = await getStore(
      new Request("https://buzzcafe.com.br/loja?campaign=launch")
    );
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://www.buzzcafe.com.br/loja?campaign=launch"
    );
    expect(response.headers.get("cache-control")).toContain("public");
  });

  it("rejects an unexpected host with 400 and no-store instead of creating an open proxy", async () => {
    const response = await getStore(new Request("https://attacker.example/loja"));
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("normalizes loja-inicial, validates store slugs, and proxies valid non-canonical slugs", async () => {
    const aliasResponse = await getStoreAlias(
      new Request("https://www.buzzcafe.com.br/loja/loja-inicial?utm_medium=qr"),
      { params: Promise.resolve({ storeSlug: "loja-inicial" }) }
    );
    expect(aliasResponse.status).toBe(308);
    expect(aliasResponse.headers.get("location")).toBe(
      "https://www.buzzcafe.com.br/loja?utm_medium=qr"
    );
    expect(aliasResponse.headers.get("cache-control")).toContain("public");

    const invalidSlug = await getStoreAlias(
      new Request("https://www.buzzcafe.com.br/loja/INVALID_SLUG"),
      { params: Promise.resolve({ storeSlug: "INVALID_SLUG" }) }
    );
    expect(invalidSlug.status).toBe(404);
    expect(invalidSlug.headers.get("cache-control")).toBe("no-store");

    const upstream = vi.fn<(request: Request) => Promise<Response>>(
      async () =>
        new Response("<html>Unidade Brás</html>", {
          headers: { "content-type": "text/html" },
        })
    );
    vi.stubGlobal("fetch", upstream);

    const validOtherSlug = await headStoreAlias(
      new Request("https://www.buzzcafe.com.br/loja/unidade-bras?ref=qr", {
        method: "HEAD",
      }),
      { params: Promise.resolve({ storeSlug: "unidade-bras" }) }
    );
    expect(validOtherSlug.status).toBe(200);
    expect(validOtherSlug.body).toBeNull();
    expect((upstream.mock.calls[0]?.[0] as Request).url).toBe(
      "https://buzz-cafe-pdv.p12ulokr.chatgpt.site/loja/unidade-bras?ref=qr"
    );
  });

  it("proxies storefront assets, media, and menu images and preserves status, headers, and body", async () => {
    const upstream = vi.fn<(request: Request) => Promise<Response>>(
      async (request) => {
        if (request.url.endsWith(".webp")) {
          return new Response("webp-bytes", {
            headers: { "content-type": "image/webp" },
          });
        }
        return new Response("png-bytes", {
          headers: { "content-type": "image/png" },
        });
      }
    );
    vi.stubGlobal("fetch", upstream);

    const [asset, media, headMedia, menu, headMenu] = await Promise.all([
      getStoreAsset(
        new Request(
          "https://www.buzzcafe.com.br/loja-assets/assets/app-123.js"
        ),
        { params: Promise.resolve({ path: ["assets", "app-123.js"] }) }
      ),
      getPublicMedia(
        new Request("https://www.buzzcafe.com.br/media/products/latte.webp"),
        { params: Promise.resolve({ path: ["products", "latte.webp"] }) }
      ),
      headPublicMedia(
        new Request("https://www.buzzcafe.com.br/media/products/latte.webp", {
          method: "HEAD",
        }),
        { params: Promise.resolve({ path: ["products", "latte.webp"] }) }
      ),
      getMenuImage(
        new Request("https://www.buzzcafe.com.br/menu/iced_latte.png"),
        { params: Promise.resolve({ path: ["iced_latte.png"] }) }
      ),
      headMenuImage(
        new Request("https://www.buzzcafe.com.br/menu/iced_latte.png", {
          method: "HEAD",
        }),
        { params: Promise.resolve({ path: ["iced_latte.png"] }) }
      ),
    ]);

    expect(asset.status).toBe(200);
    expect(asset.headers.get("cache-control")).toBe(
      "public, max-age=31536000, immutable"
    );
    expect(await asset.text()).toBe("png-bytes");

    expect(media.status).toBe(200);
    expect(media.headers.get("content-type")).toBe("image/webp");
    expect(media.headers.get("cache-control")).toContain("public");
    expect(await media.text()).toBe("webp-bytes");
    expect(headMedia.status).toBe(200);
    expect(headMedia.body).toBeNull();

    expect(menu.status).toBe(200);
    expect(menu.headers.get("content-type")).toBe("image/png");
    expect(await menu.text()).toBe("png-bytes");

    expect(headMenu.status).toBe(200);
    expect(headMenu.body).toBeNull();
  });

  it("preserves 304 Not Modified and 502 upstream errors across asset, media, and menu routes", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (request: Request) => {
        if (request.headers.get("if-none-match") === '"etag-1"') {
          return new Response(null, {
            headers: { "cache-control": "public, max-age=300", etag: '"etag-1"' },
            status: 304,
          });
        }
        return new Response("upstream error", {
          headers: {
            "cache-control": "no-store",
            "content-type": "text/plain",
          },
          status: 502,
        });
      })
    );

    const conditionalReq = (url: string) =>
      new Request(url, { headers: { "if-none-match": '"etag-1"' } });

    const [media304, menu304, asset304] = await Promise.all([
      getPublicMedia(
        conditionalReq("https://www.buzzcafe.com.br/media/latte.webp"),
        { params: Promise.resolve({ path: ["latte.webp"] }) }
      ),
      getMenuImage(
        conditionalReq("https://www.buzzcafe.com.br/menu/latte.png"),
        { params: Promise.resolve({ path: ["latte.png"] }) }
      ),
      getStoreAsset(
        conditionalReq("https://www.buzzcafe.com.br/loja-assets/logo.webp"),
        { params: Promise.resolve({ path: ["logo.webp"] }) }
      ),
    ]);

    expect(media304.status).toBe(304);
    expect(media304.headers.get("etag")).toBe('"etag-1"');
    expect(media304.body).toBeNull();
    expect(menu304.status).toBe(304);
    expect(asset304.status).toBe(304);

    const [media502, menu502, asset502] = await Promise.all([
      getPublicMedia(
        new Request("https://www.buzzcafe.com.br/media/latte.webp"),
        { params: Promise.resolve({ path: ["latte.webp"] }) }
      ),
      getMenuImage(
        new Request("https://www.buzzcafe.com.br/menu/latte.png"),
        { params: Promise.resolve({ path: ["latte.png"] }) }
      ),
      headStoreAsset(
        new Request("https://www.buzzcafe.com.br/loja-assets/logo.webp", {
          method: "HEAD",
        }),
        { params: Promise.resolve({ path: ["logo.webp"] }) }
      ),
    ]);

    expect(media502.status).toBe(502);
    expect(media502.headers.get("cache-control")).toBe("no-store");
    expect(menu502.status).toBe(502);
    expect(menu502.headers.get("cache-control")).toBe("no-store");
    expect(asset502.status).toBe(502);
    expect(asset502.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects upstream HTML fallbacks with 404 (no-store, 30 s for menu photos) and cancels unused upstream streams", async () => {
    const assetStream = streamWithCancelSpy("text/html; charset=utf-8");
    const mediaStream = streamWithCancelSpy("text/html");
    const menuStream = streamWithCancelSpy("text/html");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (request: Request) => {
        if (request.url.includes("/loja-assets/")) return assetStream.response;
        if (request.url.includes("/media/")) return mediaStream.response;
        return menuStream.response;
      })
    );

    const [asset, media, menu] = await Promise.all([
      getStoreAsset(
        new Request("https://www.buzzcafe.com.br/loja-assets/missing.js"),
        { params: Promise.resolve({ path: ["missing.js"] }) }
      ),
      getPublicMedia(
        new Request("https://www.buzzcafe.com.br/media/missing.webp"),
        { params: Promise.resolve({ path: ["missing.webp"] }) }
      ),
      getMenuImage(
        new Request("https://www.buzzcafe.com.br/menu/missing.webp"),
        { params: Promise.resolve({ path: ["missing.webp"] }) }
      ),
    ]);

    for (const response of [asset, media]) {
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    // A missing menu photo is remembered for 30 s so a broken link does not hit the upstream each time.
    expect(menu.status).toBe(404);
    expect(menu.headers.get("cache-control")).toBe("public, max-age=30, s-maxage=30");
    expect(assetStream.cancel).toHaveBeenCalledOnce();
    expect(mediaStream.cancel).toHaveBeenCalledOnce();
    expect(menuStream.cancel).toHaveBeenCalledOnce();
  });

  it("rejects path traversal at the route handler boundary with 404 no-store", async () => {
    const response = await getPublicMedia(
      new Request("https://www.buzzcafe.com.br/media/.."),
      { params: Promise.resolve({ path: [".."] }) }
    );
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("keeps the obsolete landing API closed with 404 no-store across methods", async () => {
    const req = (method: string) =>
      new Request(
        "https://www.buzzcafe.com.br/api/public/stores/loja-inicial/catalog",
        { method }
      );

    const [getRes, headRes, postRes, optionsRes] = await Promise.all([
      getPublicApi(req("GET")),
      headPublicApi(req("HEAD")),
      postPublicApi(req("POST")),
      optionsPublicApi(req("OPTIONS")),
    ]);

    for (const response of [getRes, headRes, postRes, optionsRes]) {
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("content-type")).toBe(
        "application/json; charset=utf-8"
      );
    }

    expect(await getRes.json()).toEqual({ error: "Rota pública indisponível." });
    expect(headRes.body).toBeNull();
  });

  it("caps the edge cache of /menu and /media at 5 minutes but keeps no-store and private", async () => {
    const upstreamCache = new Map<string, string>([
      ["/media/long.webp", "public, max-age=86400, s-maxage=604800"],
      ["/menu/long.png", "public, max-age=3600, s-maxage=86400"],
      ["/media/secret.webp", "private, max-age=60"],
      ["/menu/nostore.png", "no-store"],
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (request: Request) => {
        const path = new URL(request.url).pathname;
        return new Response("img", {
          headers: {
            "cache-control": upstreamCache.get(path) ?? "",
            "content-type": "image/png",
          },
        });
      })
    );
    const call = (
      handler: typeof getPublicMedia,
      prefix: string,
      name: string
    ) =>
      handler(new Request(`https://www.buzzcafe.com.br/${prefix}/${name}`), {
        params: Promise.resolve({ path: [name] }),
      });

    const [mediaLong, menuLong, mediaPrivate, menuNoStore] = await Promise.all([
      call(getPublicMedia, "media", "long.webp"),
      call(getMenuImage, "menu", "long.png"),
      call(getPublicMedia, "media", "secret.webp"),
      call(getMenuImage, "menu", "nostore.png"),
    ]);

    for (const response of [mediaLong, menuLong]) {
      const cache = response.headers.get("cache-control") ?? "";
      expect(cache).toContain("max-age=300");
      expect(cache).toContain("s-maxage=300");
      expect(cache).not.toContain("86400");
      expect(cache).not.toContain("604800");
    }
    expect(mediaPrivate.headers.get("cache-control")).toBe("private, max-age=60");
    expect(menuNoStore.headers.get("cache-control")).toBe("no-store");
  });

  it("serves the last good /loja HTML on timeout, network error and 5xx, and answers 502 for a path never fetched", async () => {
    const html = "<html>Buzz good</html>";
    const ok = () =>
      new Response(html, {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    const upstream = vi.fn<(request: Request) => Promise<Response>>(
      async () => ok()
    );
    vi.stubGlobal("fetch", upstream);

    const first = await getStore(new Request("https://www.buzzcafe.com.br/loja"));
    expect(first.status).toBe(200);
    expect(first.headers.get("x-buzz-stale")).toBeNull();
    expect(await first.text()).toBe(html);
    // The last good copy is stored asynchronously after the response body is read.
    await new Promise((resolve) => setTimeout(resolve, 20));

    const failures: Array<() => Promise<Response>> = [
      async () => {
        throw new DOMException("The operation timed out.", "TimeoutError");
      },
      async () => {
        throw new TypeError("fetch failed");
      },
      async () => new Response("boom", { status: 500 }),
      async () => new Response("bad gateway", { status: 502 }),
      async () => new Response("unavailable", { status: 503 }),
    ];
    for (const failure of failures) {
      upstream.mockImplementationOnce(failure);
      const stale = await getStore(
        new Request("https://www.buzzcafe.com.br/loja")
      );
      expect(stale.status).toBe(200);
      expect(stale.headers.get("x-buzz-stale")).toBe("1");
      expect(stale.headers.get("cache-control")).toBe("no-store");
      expect(await stale.text()).toBe(html);
    }

    upstream.mockImplementationOnce(async () => {
      throw new TypeError("fetch failed");
    });
    const never = await getStoreAlias(
      new Request("https://www.buzzcafe.com.br/loja/unidade-nunca"),
      { params: Promise.resolve({ storeSlug: "unidade-nunca" }) }
    );
    expect(never.status).toBe(502);
    expect(never.headers.get("x-buzz-stale")).toBeNull();
  });
});
