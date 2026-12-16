import { expect, test } from "@playwright/test";

for (const width of [375, 768, 1440]) {
  for (const theme of ["light", "dark"]) {
    test(`reliability at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 820 });
      await page.addInitScript((name) => {
        localStorage.setItem(
          "vyos-theme",
          JSON.stringify({ state: { theme: name }, version: 0 }),
        );
        localStorage.setItem(
          "vyos-auth",
          JSON.stringify({
            state: { isAuthenticated: true, username: "demo" },
            version: 0,
          }),
        );
      }, theme);
      let offline = false;
      const entries = Array.from({ length: 5000 }, (_, i) => ({
        protocol: "tcp",
        src: `device-${i}`,
        dst: "192.0.2.1",
        dport: "443",
        state: "ESTABLISHED",
        bytes: i,
        packets: i,
      }));
      await page.route("**/api/**", (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname.endsWith("/conntrack")) {
          if (offline)
            return route.fulfill({
              status: 503,
              json: { detail: "Router unavailable", request_id: "mock-ref" },
            });
          return route.fulfill({ json: { entries } });
        }
        if (pathname.endsWith("/hostname"))
          return route.fulfill({ json: { hostname: "lab" } });
        if (pathname.endsWith("/reachable"))
          return route.fulfill({ json: { reachable: true } });
        if (pathname.endsWith("/notifications"))
          return route.fulfill({
            json: { active: [], events: [], unread: 0, limits: {} },
          });
        return route.fulfill({ status: 503, json: {} });
      });

      await page.goto("/connections");
      const table = page.getByRole("table");
      await expect(table).toHaveAttribute("aria-rowcount", "5001");
      expect(await table.locator("tbody tr").count()).toBeLessThan(30);
      await page.getByLabel("Sort connections").selectOption("bytes");
      await expect(
        page.getByText("device-4999", { exact: true }),
      ).toBeVisible();
      const region = page.getByRole("region", {
        name: "Scrollable connection table",
      });
      await region.evaluate((node) => {
        node.scrollTop = node.scrollHeight;
      });
      await expect(page.getByText("device-0", { exact: true })).toBeVisible();
      await page.getByLabel("Filter connections").fill("device-1337");
      await expect(
        page.getByText("device-1337", { exact: true }),
      ).toBeVisible();
      await expect(table).toHaveAttribute("aria-rowcount", "2");
      expect(
        await page
          .locator("main")
          .evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBeLessThanOrEqual(1);
      await page.getByRole("button", { name: "Favorite Connections" }).click();

      await page.keyboard.press("Control+k");
      await page
        .getByRole("combobox", { name: "Search commands" })
        .fill("System");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/system$/);
      await page.getByRole("textbox", { name: "New hostname" }).fill("unsent");
      await page.keyboard.press("Control+k");
      await page
        .getByRole("combobox", { name: "Search commands" })
        .fill("Connections");
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("alertdialog", { name: "Discard form edits?" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Keep editing" }).click();
      await expect(
        page.getByRole("textbox", { name: "New hostname" }),
      ).toHaveValue("unsent");
      if (width < 1024)
        await page.getByRole("button", { name: "Open navigation" }).click();
      await page.getByRole("link", { name: "Favorites · Connections" }).click();
      await page.getByRole("button", { name: "Discard and leave" }).click();
      await expect(page).toHaveURL(/\/connections$/);
      await page.reload();
      await expect(page.getByLabel("Sort connections")).toHaveValue("bytes");
      await expect(
        page.getByRole("button", { name: "Favorite Connections" }),
      ).toHaveAttribute("aria-pressed", "true");
      if (width === 1440) {
        await expect(table).toBeVisible();
        offline = true;
        await expect(page.getByRole("alert")).toContainText("mock-ref", {
          timeout: 10000,
        });
        await expect(table).toBeVisible();
        offline = false;
        await page.getByRole("button", { name: "Retry", exact: true }).click();
        await expect(page.getByRole("alert")).toHaveCount(0);
      }
    });
  }
}
