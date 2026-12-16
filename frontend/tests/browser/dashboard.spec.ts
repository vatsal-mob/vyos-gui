import { expect, test } from "@playwright/test";
import { simulation } from "./operations";
for (const width of [375, 768, 1440])
  for (const theme of ["light", "dark"]) {
    test(`dashboard at ${width}px in ${theme}`, async ({ page }) => {
      const mock = simulation();
      let offline = false;
      await page.setViewportSize({ width, height: 850 });
      await page.addInitScript((theme) => {
        localStorage.setItem(
          "vyos-theme",
          JSON.stringify({ state: { theme }, version: 0 }),
        );
        localStorage.setItem(
          "vyos-auth",
          JSON.stringify({
            state: { isAuthenticated: true, username: "demo" },
            version: 0,
          }),
        );
      }, theme);
      await page.route("**/api/**", async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        const json = mock(
          url,
          req.method() === "PUT" ? req.postDataJSON() : undefined,
        );
        if (!json || (offline && url.pathname.endsWith("/live")))
          return route.fulfill({ status: 503, json: {} });
        await route.fulfill({ json });
      });
      await page.goto("/dashboard");
      await expect(page.getByText("edge-lab", { exact: false })).toBeVisible();
      await expect(
        page.getByLabel("WAN traffic chart. Drag to zoom."),
      ).toBeVisible();
      expect(
        await page
          .locator("main")
          .evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      await page.getByText("30d", { exact: true }).click();
      await expect(page.getByText("41200 / 42000")).toBeVisible();
      await page.getByText("Zoom in").click();
      await page.getByText("Reset zoom").click();
      const download = page.waitForEvent("download");
      await page.getByText("CSV", { exact: true }).click();
      expect((await download).suggestedFilename()).toBe("vyos-performance.csv");
      await page.getByLabel("Notifications, 1 unread").click();
      await page.getByText("Mark all read").click();
      await expect(page.getByText("Mark all read")).toBeDisabled();
      await page.getByText("Thresholds", { exact: true }).click();
      await page.getByLabel("CPU (%)", { exact: true }).fill("72");
      await page.getByText("Save thresholds").click();
      await expect(page.getByText("Thresholds saved")).toBeVisible();
      await page.getByLabel("Close notifications").click();
      await page.getByLabel("Rank consumers by").selectOption("by_bytes");
      await expect(page.getByText("12.9 MB")).toBeVisible();
      await page.getByText("Customize").click();
      await page.getByRole("checkbox", { name: "Internet health" }).uncheck();
      await expect(
        page.getByRole("heading", { name: "Internet health" }),
      ).toHaveCount(0);
      if (width === 1440) {
        offline = true;
        await expect(page.getByText("Stale", { exact: true })).toBeVisible({
          timeout: 10000,
        });
        await expect(
          page.getByText("edge-lab", { exact: false }),
        ).toBeVisible();
      }
    });
  }
