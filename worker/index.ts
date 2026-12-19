import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS?: {
    fetch(request: Request): Promise<Response>;
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

type EdgeCacheStorage = {
  default?: Cache;
};

const PROXY_CACHEABLE_PREFIXES = ["/loja-assets/", "/media/", "/menu/"];
const STATIC_DOCUMENT_PATHS = new Set(["/", "/robots.txt", "/sitemap.xml"]);
const STATIC_DOCUMENT_CACHE_CONTROL =
  "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400";

function isProxyAssetPath(pathname: string): boolean {
  return PROXY_CACHEABLE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function canUseEdgeCache(request: Request, url: URL): boolean {
  return (
    request.method === "GET" &&
    isProxyAssetPath(url.pathname) &&
    !request.headers.has("if-none-match") &&
    !request.headers.has("if-modified-since") &&
    !request.headers.has("range")
  );
}

function getEdgeCache(): Cache | undefined {
  const storage = (globalThis as { caches?: EdgeCacheStorage }).caches;
  return storage?.default;
}

const worker = {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/_vinext/image") {
      return new Response("Otimização de imagem indisponível.", {
        headers: {
          "cache-control": "no-store",
          "content-type": "text/plain; charset=utf-8",
        },
        status: 404,
      });
    }

    const edgeCache = canUseEdgeCache(request, url) ? getEdgeCache() : undefined;
    const cacheKey = edgeCache
      ? new Request(new URL(url.pathname, url.origin).toString(), {
          method: "GET",
        })
      : undefined;

    if (edgeCache && cacheKey) {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const response = await handler.fetch(request, env, ctx);

    if (
      STATIC_DOCUMENT_PATHS.has(url.pathname) &&
      response.status === 200 &&
      !response.headers.has("cache-control")
    ) {
      const headers = new Headers(response.headers);
      headers.set("cache-control", STATIC_DOCUMENT_CACHE_CONTROL);
      return new Response(response.body, {
        headers,
        status: response.status,
        statusText: response.statusText,
      });
    }

    if (
      edgeCache &&
      cacheKey &&
      response.status === 200 &&
      /\bpublic\b/i.test(response.headers.get("cache-control") ?? "")
    ) {
      ctx.waitUntil(edgeCache.put(cacheKey, response.clone()));
    }

    return response;
  },
};

export default worker;
