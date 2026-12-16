import { test, expect } from "@playwright/test";
import { simulation } from "./operations";
for (const width of [375, 768, 1440])
  for (const theme of ["light", "dark"]) {
    test(`device review at ${width}px in ${theme}`, async ({ page }) => {
      const mock = simulation();
      const now = Math.floor(Date.now() / 1000);
      const item = {
        mac: "02:00:00:00:00:08",
        active: true,
        reserved: false,
        observed: true,
        first_seen: now - 3600,
        last_seen: now,
        addresses: [{ ip: "192.0.2.8", interface: "eth1.40", vlan: 40 }],
        entries: [
          {
            kind: "active",
            name: "Office",
            ip: "192.0.2.8",
            pool: "LAN",
            expiry: "tomorrow",
          },
        ],
        profile: {},
      };
      const writes: string[] = [];
      await page.setViewportSize({ width, height: 820 });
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
          url = new URL(req.url()),
          path = url.pathname;
        const reply = (json: unknown) => route.fulfill({ json });
        if (req.method() !== "GET") writes.push(path);
        if (path === "/api/dhcp/inventory")
          return reply({
            enabled: true,
            fresh: true,
            flow_enabled: true,
            scanned_at: now,
            dhcp_available: true,
            items: [
              item,
              {
                mac: "02:00:00:00:00:09",
                active: true,
                reserved: false,
                entries: [],
              },
            ],
          });
        if (path.endsWith(item.mac)) {
          if (req.method() === "PUT") {
            item.profile = req.postDataJSON();
            return reply(item.profile);
          }
          return reply({
            events: [{ ts: now, addresses: item.addresses }],
            samples: [{ ts: now, bytes: 1234 }],
          });
        }
        if (path === "/api/stage/dhcp/static-mapping") {
          expect(req.postDataJSON()).toMatchObject({
            mac: item.mac,
            ip: "192.0.2.8",
            pool: "LAN",
          });
          return reply({ staged: ["first", "second"] });
        }
        if (path === "/api/vyos/configure/review")
          return reply({
            revision: "demo",
            timed_commit: false,
            changes: ["192.0.2.8", item.mac].map((v) => ({
              kind: "set",
              path: "LAN lab",
              before: [],
              after: [v],
            })),
          });
        return reply(mock(url) ?? {});
      });
      await page.goto("/devices");
      await expect(page.getByText("Connectivity unknown")).toBeVisible();
      await expect(page.getByText("Office", { exact: true })).toBeVisible();
      expect(
        await page
          .locator("main")
          .evaluate((e) => e.scrollWidth - e.clientWidth),
      ).toBeLessThanOrEqual(1);
      await page.getByText("Office", { exact: true }).click();
      const drawer = page.getByRole("dialog");
      await expect(drawer.getByText(/VLAN 40/)).toBeVisible();
      await expect(drawer.getByText(/Daily usage unavailable/)).toBeVisible();
      expect(
        await drawer.evaluate((e) => e.scrollWidth - e.clientWidth),
      ).toBeLessThanOrEqual(1);
      await drawer.getByLabel("Alias").fill("Design desk");
      await drawer.getByLabel("Group", { exact: true }).fill("Work");
      await drawer.getByLabel("phone icon").click();
      await drawer.getByText("Save profile").click();
      await expect(drawer.getByText("Profile saved")).toBeVisible();
      await drawer.getByLabel("Close device").click();
      await page.getByLabel("Search devices").fill("Work");
      await page.getByText("Save filter", { exact: true }).click();
      await page.getByLabel("Filter name").fill("Workstation list");
      await page.getByText("Save", { exact: true }).click();
      await page.reload();
      await page.getByText("Workstation list").click();
      await expect(page.getByLabel("Search devices")).toHaveValue("Work");
      const dl = page.waitForEvent("download");
      await page.getByText("CSV", { exact: true }).click();
      expect((await dl).suggestedFilename()).toBe("devices.csv");
      await page.getByText("Design desk", { exact: true }).click();
      await drawer.getByText("Stage reservation").click();
      await page.getByText("Review changes").click();
      await expect(
        page.getByLabel("Pending configuration").getByText(/192.0.2.8/),
      ).toBeVisible();
      expect(writes).toEqual([
        "/api/dhcp/inventory/" + item.mac,
        "/api/stage/dhcp/static-mapping",
        "/api/vyos/configure/review",
      ]);
    });
  }
