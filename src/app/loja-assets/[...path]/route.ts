import { proxyPublicStoreRequest, publicProxyPath } from "@/lib/public-store-proxy";

const NOT_FOUND_HEADERS = {
  "cache-control": "no-store",
  "content-type": "text/plain; charset=utf-8",
};

type Context = { params: Promise<{ path: string[] }> };

async function asset(request: Request, context: Context) {
  try {
    const response = await proxyPublicStoreRequest(request, publicProxyPath("/loja-assets", (await context.params).path), { mode: "passthrough" });
    if (response.status === 304 || response.status >= 500) {
      return response;
    }
    if (response.headers.get("content-type")?.startsWith("text/html")) {
      await response.body?.cancel().catch(() => undefined);
      return new Response("Asset não encontrado.", { headers: NOT_FOUND_HEADERS, status: 404 });
    }
    return response;
  } catch {
    return new Response("Asset não encontrado.", { headers: NOT_FOUND_HEADERS, status: 404 });
  }
}

export { asset as GET, asset as HEAD };
