import { expect, test } from "@playwright/test";

for (const width of [375, 768, 1440]) {
  for (const theme of ["light", "dark"]) {
    test(`timed change at ${width}px in ${theme}`, async ({ page }) => {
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
      let state = "idle";
      let ready = false;
      let confirms = 0;
      const status = () => ({
        state,
        ready,
        remaining: 158,
        margin: 15,
        snapshot: 42,
      });
      await page.route("**/api/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        const send = (json: unknown) => route.fulfill({ json });
        if (path === "/api/system/hostname") return send({ hostname: "old" });
        if (path === "/api/system/users") return send([]);
        if (path === "/api/stage/system/hostname")
          return send({ staged: ["ticket"] });
        if (path === "/api/vyos/configure/review")
          return send({
            timed_commit: true,
            revision: "review",
            changes: [
              {
                kind: "modify",
                path: "system host-name",
                before: ["old"],
                after: ["new"],
              },
            ],
          });
        if (path === "/api/vyos/configure") {
          state = "awaiting_confirmation";
          return send(status());
        }
        if (path === "/api/vyos/confirmation")
          return send(state === "idle" ? { state } : status());
        if (path === "/api/vyos/confirmation/42/confirm") {
          confirms++;
          state = "saved";
          return send(status());
        }
        if (path === "/api/vyos/confirmation/42/cancel") {
          state = "awaiting_rollback";
          return send(status());
        }
        return route.fulfill({ status: 503, json: {} });
      });
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      await page.goto("/system");
      await page.getByPlaceholder("new-hostname").fill("new");
      await click("Stage hostname");
      await click("Review changes");
      await click("Apply temporarily");
      const timer = page.getByRole("timer");
      await expect(timer).toHaveText(/2:3[67]/);
      await expect(
        page.getByRole("button", { name: "Confirm and save" }),
      ).toBeDisabled();
      await expect(timer).not.toHaveText("2:38");
      ready = true;
      await page.reload();
      const banner = page.getByRole("complementary", {
        name: "Timed configuration",
      });
      await expect(banner).toBeVisible();
      expect(
        await banner.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBe(0);
      if (theme === "dark") {
        await click("Let it roll back");
        await expect(banner).toContainText("Waiting for the router to revert");
        state = "rolled_back";
        await page.reload();
        await expect(banner).toContainText("Rollback verified");
        expect(confirms).toBe(0);
      } else {
        await click("Confirm and save");
        await expect(banner).toContainText("Confirmed and saved");
        expect(confirms).toBe(1);
      }
    });
  }
}
