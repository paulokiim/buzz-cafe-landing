import { afterEach, describe, expect, it, vi } from "vitest";

const handlerFetchMock = vi.hoisted(() => vi.fn<() => Promise<Response>>());

vi.mock("vinext/server/app-router-entry", () => ({
  default: {
    fetch: handlerFetchMock,
  },
}));

import worker from "./index";

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function createContext() {
  const promises: Promise<unknown>[] = [];
  return {
    ctx: {
      passThroughOnException: vi.fn(),
      waitUntil: (promise: Promise<unknown>) => {
        promises.push(promise);
      },
    },
    flush: () => Promise.all(promises),
  };
}

describe("Cloudflare Worker entrypoint", () => {
  it("fails closed with 404 no-store on the unsupported /_vinext/image route", async () => {
    const { ctx } = createContext();
    const response = await worker.fetch(
      new Request("https://www.buzzcafe.com.br/_vinext/image?url=/foo.webp&w=640"),
      {},
      ctx
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(handlerFetchMock).not.toHaveBeenCalled();
  });

  it("adds s-maxage + stale-while-revalidate Cache-Control to static documents when omitted", async () => {
    handlerFetchMock.mockResolvedValue(
      new Response("<html>Home</html>", {
        headers: { "content-type": "text/html; charset=utf-8" },
        status: 200,
      })
    );

    const { ctx } = createContext();
    const response = await worker.fetch(
      new Request("https://www.buzzcafe.com.br/"),
      {},
      ctx
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400"
    );
  });

  it("serves edge-cached proxy assets on repeat GET without conditional headers and caches only public 200 responses", async () => {
    const store = new Map<string, Response>();
    const match = vi.fn(async (req: Request) => store.get(req.url)?.clone());
    const put = vi.fn(async (req: Request, res: Response) => {
      store.set(req.url, res);
    });
    vi.stubGlobal("caches", { default: { match, put } });

    handlerFetchMock.mockResolvedValueOnce(
      new Response("webp-bytes", {
        headers: {
          "cache-control": "public, max-age=3600",
          "content-type": "image/webp",
        },
        status: 200,
      })
    );

    const { ctx, flush } = createContext();
    const first = await worker.fetch(
      new Request("https://www.buzzcafe.com.br/menu/combo.webp?fbclid=1"),
      {},
      ctx
    );
    await flush();

    expect(first.status).toBe(200);
    expect(await first.text()).toBe("webp-bytes");
    expect(put).toHaveBeenCalledOnce();
    expect(handlerFetchMock).toHaveBeenCalledOnce();

    const second = await worker.fetch(
      new Request("https://www.buzzcafe.com.br/menu/combo.webp?fbclid=2"),
      {},
      ctx
    );
    expect(second.status).toBe(200);
    expect(await second.text()).toBe("webp-bytes");
    expect(handlerFetchMock).toHaveBeenCalledOnce();

    handlerFetchMock.mockResolvedValueOnce(
      new Response(null, {
        headers: { "cache-control": "public, max-age=300", etag: '"e1"' },
        status: 304,
      })
    );
    const conditional = await worker.fetch(
      new Request("https://www.buzzcafe.com.br/menu/combo.webp", {
        headers: { "if-none-match": '"e1"' },
      }),
      {},
      ctx
    );
    await flush();
    expect(conditional.status).toBe(304);
    expect(put).toHaveBeenCalledOnce();
  });
});
