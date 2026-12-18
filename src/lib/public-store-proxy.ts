const PRODUCTION_UPSTREAM_ORIGIN = "https://buzz-cafe-pdv.p12ulokr.chatgpt.site";
const PUBLIC_ORIGIN = "https://www.buzzcafe.com.br";
// Long enough for a cold start of the upstream; stale-if-error covers anything slower or broken.
const HTML_UPSTREAM_TIMEOUT_MS = 15_000;
const PASSTHROUGH_UPSTREAM_TIMEOUT_MS = 6_000;
// Files whose name does not change when the picture does (menu photos, media) cannot be invalidated
// at the edge, so they stay short: an owner's new photo shows up within minutes.
export const PUBLIC_ASSET_CACHE_CONTROL = "public, max-age=300, s-maxage=300, stale-while-revalidate=60";
const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";
// A missing image is cached briefly so a broken link does not hit the upstream on every request.
export const MISSING_ASSET_CACHE_CONTROL = "public, max-age=30, s-maxage=30";

// Last good storefront HTML per path, served when the upstream fails or is too slow (stale-if-error).
const STALE_HTML_MAX_ENTRIES = 32;
const STALE_HTML_MAX_BYTES = 1_000_000;
type StaleHtml = { body: string; headers: [string, string][]; status: number };
const staleHtml = new Map<string, StaleHtml>();

export function clearStaleStorefrontHtml() {
  staleHtml.clear();
}

function rememberHtml(key: string, response: Response) {
  void response.text().then((body) => {
    if (body.length > STALE_HTML_MAX_BYTES) return;
    staleHtml.delete(key);
    staleHtml.set(key, { body, headers: [...response.headers], status: response.status });
    while (staleHtml.size > STALE_HTML_MAX_ENTRIES) {
      const oldest = staleHtml.keys().next().value;
      if (oldest === undefined) break;
      staleHtml.delete(oldest);
    }
  }).catch(() => undefined);
}

function staleStorefrontResponse(key: string) {
  const stored = staleHtml.get(key);
  if (!stored) return null;
  const headers = new Headers(stored.headers);
  // Never let a browser or the edge keep the old page once the upstream is back.
  headers.set("cache-control", "no-store");
  headers.set("x-buzz-stale", "1");
  return new Response(stored.body, { headers, status: stored.status });
}

const STOREFRONT_CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "connect-src 'self' https://api-pdv.buzzcafe.com.br https://www.facebook.com",
  "font-src 'self' data:",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "img-src 'self' data: blob: https://www.facebook.com",
  "object-src 'none'",
  "script-src 'self' 'unsafe-inline' https://connect.facebook.net",
  "style-src 'self' 'unsafe-inline'",
].join("; ");

type Fetcher = (request: Request) => Promise<Response>;
type ProxyMode = "html" | "passthrough";
type ProxyPrefix = "/loja" | "/loja-assets" | "/media" | "/menu";

type ProxyOptions = {
  fetcher?: Fetcher | undefined;
  mode: ProxyMode;
  timeoutMs?: number | undefined;
  upstreamOrigin?: string | undefined;
};

const REQUEST_HEADERS = new Set(["accept", "accept-language", "if-modified-since", "if-none-match", "range", "user-agent"]);
const RESPONSE_HEADERS = new Set(["accept-ranges", "cache-control", "content-disposition", "content-range", "content-security-policy", "content-type", "etag", "last-modified", "permissions-policy", "referrer-policy", "vary", "x-frame-options"]);

function isLocalHost(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

function upstreamOrigin(request: Request, override?: string) {
  const source = new URL(request.url);
  const configured = process.env.PDV_PUBLIC_UPSTREAM_ORIGIN?.trim();
  const value = override ?? configured ?? PRODUCTION_UPSTREAM_ORIGIN;
  const upstream = new URL(value);
  const production = upstream.origin === PRODUCTION_UPSTREAM_ORIGIN;
  const local = process.env.NODE_ENV !== "production"
    && source.protocol === "http:" && isLocalHost(source.hostname)
    && upstream.protocol === "http:" && isLocalHost(upstream.hostname);
  if (upstream.username || upstream.password || upstream.pathname !== "/" || upstream.search || upstream.hash || (!production && !local)) {
    throw new Error("Origem da loja pública inválida.");
  }
  return upstream.origin;
}

function requestHeaders(request: Request, source: URL) {
  const headers = new Headers();
  for (const [name, value] of request.headers) {
    if (REQUEST_HEADERS.has(name.toLowerCase())) headers.set(name, value);
  }
  headers.set("x-forwarded-host", source.host);
  headers.set("x-forwarded-proto", source.protocol.slice(0, -1));
  headers.set("x-buzz-public-route", "1");
  return headers;
}

function responseHeaders(response: Response, mode: ProxyMode, upstreamPath: string) {
  const headers = new Headers();
  for (const [name, value] of response.headers) {
    if (RESPONSE_HEADERS.has(name.toLowerCase())) headers.set(name, value);
  }
  if (mode === "html") {
    if (!headers.has("content-security-policy")) headers.set("content-security-policy", STOREFRONT_CSP);
    if (!headers.has("x-frame-options")) headers.set("x-frame-options", "DENY");
  } else if (response.status === 200) {
    if (upstreamPath.startsWith("/loja-assets/assets/")) {
      // Hashed bundles never change under the same name.
      if (!headers.has("cache-control")) headers.set("cache-control", IMMUTABLE_CACHE_CONTROL);
    } else if (!/\b(?:no-store|private)\b/i.test(headers.get("cache-control") ?? "")) {
      // The upstream may still send a day or more for these; the edge must not keep them that long.
      headers.set("cache-control", PUBLIC_ASSET_CACHE_CONTROL);
    }
  }
  headers.set("x-content-type-options", "nosniff");
  return headers;
}

function failure(mode: ProxyMode) {
  return new Response(
    mode === "html" ? "A loja está temporariamente indisponível. Tente novamente em instantes." : "Recurso indisponível.",
    { headers: { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" }, status: 502 },
  );
}

export function canonicalStorefrontRequest(request: Request) {
  const source = new URL(request.url);
  if (isLocalHost(source.hostname) || source.hostname === "www.buzzcafe.com.br") return null;
  if (source.hostname !== "buzzcafe.com.br") {
    return new Response("Host inválido.", {
      headers: { "cache-control": "no-store", "content-type": "text/plain; charset=utf-8" },
      status: 400,
    });
  }
  const target = new URL(source.pathname + source.search, PUBLIC_ORIGIN);
  return new Response(null, {
    headers: {
      "cache-control": "public, max-age=3600, s-maxage=86400",
      location: target.toString(),
    },
    status: 308,
  });
}

export function publicProxyPath(prefix: ProxyPrefix, segments: string[]) {
  const encoded = segments.map((segment) => {
    if (!segment || segment === "." || segment === ".." || segment.includes("/") || segment.includes("\\") || segment.length > 200) {
      throw new Error("Caminho público inválido.");
    }
    return encodeURIComponent(segment);
  });
  return encoded.length ? `${prefix}/${encoded.join("/")}` : prefix;
}

export async function proxyPublicStoreRequest(request: Request, upstreamPath: string, options: ProxyOptions) {
  let upstream: string;
  try {
    upstream = upstreamOrigin(request, options.upstreamOrigin);
  } catch {
    return failure(options.mode);
  }
  const source = new URL(request.url);
  const target = new URL(upstreamPath, upstream);
  if (options.mode === "html") target.search = source.search;
  const timeoutMs = options.timeoutMs ?? (options.mode === "html" ? HTML_UPSTREAM_TIMEOUT_MS : PASSTHROUGH_UPSTREAM_TIMEOUT_MS);
  const staleKey = options.mode === "html" && request.method === "GET" ? target.pathname : null;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]);
  try {
    const response = await (options.fetcher ?? fetch)(new Request(target, {
      headers: requestHeaders(request, source),
      method: request.method,
      redirect: "manual",
      signal,
    }));
    if (staleKey && response.status >= 500) {
      const stale = staleStorefrontResponse(staleKey);
      if (stale) {
        await response.body?.cancel().catch(() => undefined);
        return stale;
      }
    }
    const headers = responseHeaders(response, options.mode, upstreamPath);
    const location = response.headers.get("location");
    if (location) {
      const resolved = new URL(location, upstream);
      if (resolved.origin === upstream) {
        const publicLocation = new URL(resolved.pathname + resolved.search, source.origin);
        if (publicLocation.pathname === "/loja/loja-inicial") publicLocation.pathname = "/loja";
        headers.set("location", publicLocation.toString());
      }
    }
    const isNullBody = request.method === "HEAD" || response.status === 204 || response.status === 205 || response.status === 304;
    if (isNullBody) {
      await response.body?.cancel().catch(() => undefined);
    }
    if (staleKey && response.status === 200 && /^text\/html\b/i.test(headers.get("content-type") ?? "")) {
      rememberHtml(staleKey, new Response(response.clone().body, { headers, status: 200 }));
    }
    return new Response(isNullBody ? null : response.body, { headers, status: response.status, statusText: response.statusText });
  } catch {
    return (staleKey && staleStorefrontResponse(staleKey)) || failure(options.mode);
  }
}

export const PUBLIC_STORE_ORIGIN = PUBLIC_ORIGIN;
