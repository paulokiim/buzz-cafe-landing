import { describe, expect, it } from "vitest";

import { GET, HEAD } from "@/app/pedir/route";

describe("/pedir legacy redirect route", () => {
  it("redirects GET /pedir permanently to / preserving campaign query params", async () => {
    const response = await GET(
      new Request(
        "https://www.buzzcafe.com.br/pedir?utm_source=panfleto&utm_medium=qr&utm_region=bras"
      )
    );

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://www.buzzcafe.com.br/?utm_source=panfleto&utm_medium=qr&utm_region=bras"
    );
    expect(response.headers.get("cache-control")).toContain("public");
    expect(response.body).toBeNull();
  });

  it("handles HEAD /pedir consistently without query string", async () => {
    const response = await HEAD(new Request("https://www.buzzcafe.com.br/pedir", { method: "HEAD" }));

    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://www.buzzcafe.com.br/");
    expect(response.body).toBeNull();
  });
});
