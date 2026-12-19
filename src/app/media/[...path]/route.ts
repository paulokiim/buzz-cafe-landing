import { proxyPublicStoreRequest, publicProxyPath } from "@/lib/public-store-proxy";

type Context = { params: Promise<{ path: string[] }> };
async function media(request: Request, context: Context) {
  try {
    const response = await proxyPublicStoreRequest(request, publicProxyPath("/media", (await context.params).path), { mode: "passthrough" });
    if (!/^image\/(?:jpeg|png|webp)\b/i.test(response.headers.get("content-type") ?? "")) {
      return new Response("Imagem não encontrada.", { status: 404 });
    }
    return response;
  }
  catch { return new Response("Imagem não encontrada.", { status: 404 }); }
}
export { media as GET, media as HEAD };
