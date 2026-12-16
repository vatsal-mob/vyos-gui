import { expect, test } from "@playwright/test";

for (const width of [375, 768, 1440]) {
  for (const theme of ["light", "dark"]) {
    test(`audit export at ${width}px in ${theme} mode`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((theme) => {
        localStorage.setItem("vyos-theme", JSON.stringify({ state: { theme }, version: 0 }));
        localStorage.setItem("vyos-auth", JSON.stringify({
          state: { isAuthenticated: true, username: "demo" }, version: 0,
        }));
      }, theme);
      await page.route("**/api/**", route => route.fulfill({ status: 503, json: {} }));
      const entry = { event: "login", user: "demo", time: "2026-01-01T00:00:00Z" };
      await page.route("**/api/audit/logs**", route => route.fulfill({ json: [entry] }));
      await page.route("**/api/audit/export", route => route.fulfill({
        contentType: "application/x-ndjson", body: JSON.stringify(entry) + "\n",
        headers: { "Content-Disposition": 'attachment; filename="audit.ndjson"' },
      }));
      await page.goto("/audit");
      await expect(page.getByText("user: demo")).toBeVisible();
      const download = page.waitForEvent("download");
      await page.getByRole("link", { name: "Export all (NDJSON)" }).click();
      expect((await download).suggestedFilename()).toBe("audit.ndjson");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }
}
