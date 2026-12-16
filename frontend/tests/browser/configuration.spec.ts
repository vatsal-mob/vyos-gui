import { expect, test } from "@playwright/test";

for (const width of [375, 768, 1440]) {
  for (const theme of ["light", "dark"]) {
    test(`review and recovery at ${width}px in ${theme} mode`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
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
      let writes = 0;
      let restored = 0;
      let staged = 0;
      await page.route("**/api/**", async (route) => {
        const req = route.request();
        const path = new URL(req.url()).pathname;
        const reply = (json: unknown, status = 200) =>
          route.fulfill({ json, status });
        if (path === "/api/system/users") return reply([]);
        if (path === "/api/system/hostname") {
          if (req.method() === "GET") return reply({ hostname: "old" });
          throw new Error("Unstaged write");
        }
        if (path === "/api/stage/system/hostname") {
          return reply({ staged: [String(++staged)] });
        }
        if (path === "/api/vyos/configure/review") {
          return reply({
            revision: "abc",
            changes: req.postDataJSON().tokens.map((token: string) => ({
              kind: "modify",
              path: "system host-name",
              before: ["system host-name old"],
              after: ["system host-name new" + token],
            })),
          });
        }
        if (path === "/api/vyos/configure") {
          expect(req.postDataJSON().tokens).toEqual(["2"]);
          if (++writes === 1)
            return reply({ detail: "Configuration changed." }, 409);
          return reply({ state: "saved", snapshot: 5 });
        }
        if (path === "/api/vyos/snapshots")
          return reply({
            versions: [
              {
                id: 5,
                created: 1700000000,
                operator: "demo",
                state: "saved",
                kind: "commit",
                note: "Test change",
              },
            ],
          });
        if (path.endsWith("/compare"))
          return reply({
            revision: "xyz",
            diff: "-system host-name new2\n+system host-name old",
            identical: false,
          });
        if (path.endsWith("/restore")) {
          restored++;
          return reply({ state: "saved", snapshot: 6 });
        }
        return reply({}, 503);
      });
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true });
      await page.goto("/system");
      for (const value of ["new1", "new2"]) {
        await page.getByPlaceholder("new-hostname").fill(value);
        await button("Stage hostname").click();
        await expect(page.getByPlaceholder("new-hostname")).toHaveValue("");
      }
      await button("Review changes").click();
      await button("Remove change 1").click();
      await expect(page.getByText("+ system host-name new2")).toBeVisible();
      await expect(page.getByText("+ system host-name new1")).toHaveCount(0);
      expect(writes).toBe(0);
      await button("Apply and save").click();
      await expect(page.getByText("1 pending")).toBeVisible();
      await button("Review again").click();
      await button("Apply and save").click();
      await expect(page.getByText(/Recovery snapshot #5/)).toBeVisible();
      await page.goto("/backups");
      await button("Compare").click();
      await button("Restore configuration").click();
      await button("Cancel").click();
      expect(restored).toBe(0);
      await button("Restore configuration").click();
      await button("Restore and save").click();
      await expect(page.getByText(/Recovery snapshot #6/)).toBeVisible();
      expect(restored).toBe(1);
      expect(
        await page
          .locator("main")
          .evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBe(0);
    });
  }
}
