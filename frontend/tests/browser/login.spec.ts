import { expect, test } from "@playwright/test";

for (const width of [375, 768, 1440]) {
  for (const theme of ["light", "dark"]) {
    test(`login at ${width}px in ${theme} mode`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((theme) => {
        localStorage.setItem("vyos-theme", JSON.stringify({ state: { theme }, version: 0 }));
      }, theme);
      await page.route("**/api/**", route => route.fulfill({ status: 503, json: {} }));
      await page.goto("/login");
      await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
      await page.getByText("Advanced settings").click();
      await expect(page.getByLabel("VyOS Host")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.classList.contains("dark")))
        .toBe(theme === "dark");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }
}
