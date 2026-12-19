import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

// The hero HTML is static: the browser starts downloading its image before React runs, so the
// choice between the small and the large file cannot depend on JavaScript or navigator.connection.
const LARGE_HERO = /\/pedir-assets\/combos\/[a-z_]+(?<!-mobile)\.webp$/;
const evidenceDir = process.env.E2E_EVIDENCE_DIR;

async function heroImageRequests(page: Page, path = "/") {
  const requested: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "image") requested.push(new URL(request.url()).pathname);
  });
  await page.goto(path, { waitUntil: "networkidle" });
  // Past the carousel's first auto-advance (3 s) so the second slide mounted after hydration is covered too.
  await page.waitForTimeout(3500);
  return requested.filter((pathname) => pathname.startsWith("/pedir-assets/combos/"));
}

async function shoot(page: Page, name: string) {
  if (!evidenceDir) return;
  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: join(evidenceDir, `${name}.png`) });
}

test.describe("phone with Save-Data", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    extraHTTPHeaders: { "Save-Data": "on" },
  });

  test("never requests the large hero image on the first load", async ({ page }) => {
    const hero = await heroImageRequests(page);
    expect(hero.length, "the hero images that were fetched").toBeGreaterThan(0);
    expect(hero.filter((pathname) => LARGE_HERO.test(pathname))).toEqual([]);
    expect(hero[0]).toMatch(/-mobile\.webp$/);
    await shoot(page, "home-390-save-data");
  });
});

test.describe("phone without Save-Data", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

  test("uses the small hero image for every slide it mounts", async ({ page }) => {
    const hero = await heroImageRequests(page);
    expect(hero.filter((pathname) => LARGE_HERO.test(pathname))).toEqual([]);
    await shoot(page, "home-390");
  });
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("still gets the large hero image", async ({ page }) => {
    const hero = await heroImageRequests(page);
    expect(hero.some((pathname) => LARGE_HERO.test(pathname))).toBe(true);
    await shoot(page, "home-1280");
  });
});
