import { MISSING_ASSET_CACHE_CONTROL, proxyPublicStoreRequest, publicProxyPath } from "@/lib/public-store-proxy";

const NOT_FOUND_HEADERS = {
  "cache-control": MISSING_ASSET_CACHE_CONTROL,
  "content-type": "text/plain; charset=utf-8",
};

type Context = { params: Promise<{ path: string[] }> };
async function menuImage(request: Request, context: Context) {
  try {
    const response = await proxyPublicStoreRequest(request, publicProxyPath("/menu", (await context.params).path), { mode: "passthrough" });
    if (response.status === 304 || response.status >= 500) {
      return response;
    }
    if (!/^image\/(?:jpeg|png|webp|avif)\b/i.test(response.headers.get("content-type") ?? "")) {
      await response.body?.cancel().catch(() => undefined);
      return new Response("Imagem não encontrada.", { headers: NOT_FOUND_HEADERS, status: 404 });
    }
    return response;
  }
  catch {
    return new Response("Imagem não encontrada.", { headers: NOT_FOUND_HEADERS, status: 404 });
  }
}
export { menuImage as GET, menuImage as HEAD };
