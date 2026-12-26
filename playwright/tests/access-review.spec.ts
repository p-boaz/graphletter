import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import {
  assert_no_browser_failures,
  inspect_console_errors,
  take_snapshot,
  trace_failure,
} from "../helpers/browser-skills";

test.use({ storageState: { cookies: [], origins: [] } });

for (const width of [1280, 360]) {
  test(
    "access review works without a model or account at " + width + "px",
    async ({ page }, testInfo) => {
      const observer = inspect_console_errors(page);
      const requests: string[] = [];
      page.on("request", (request) => {
        if (request.method() === "POST" && request.url().includes("/api/"))
          requests.push(request.url());
      });
      try {
        await page.setViewportSize({ width, height: 850 });
        await page.goto("/");
        if (width < 768) {
          const menu = page.getByTestId("nav-mobile-toggle");
          await expect(menu).toBeInViewport({ ratio: 1 });
        }
        const example = page.getByRole("article", { name: "Payroll access review" });
        const panel = example.getByRole("tabpanel");
        await expect(panel).toContainText("IT-184");
        await expect(panel).not.toContainText("Absent on retest");
        await take_snapshot(page, testInfo, "review-" + width);
        for (const [name, file, text] of [
          ["Policy", "policy.txt", "Each quarter"],
          ["Export", "grants.csv", "Original permissions"],
          ["Review", "decisions.csv", "Temporary cover ended"],
          ["Retest", "retest.csv", "Absent on retest"],
        ]) {
          const tab = example.getByRole("tab", { name, exact: true });
          await tab.click();
          await expect(tab).toHaveAttribute("aria-selected", "true");
          await expect(panel).toContainText(text);
          const download = page.waitForEvent("download");
          await panel.getByRole("link", { name: "Download " + file }).click();
          expect(await readFile(await (await download).path(), "utf8")).toBe(
            await readFile("public/samples/access-review/" + file, "utf8")
          );
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth)
          ).toBeLessThanOrEqual(width);
        }
        await expect(panel.getByRole("row", { name: /lee View reports/ })).toContainText(
          "Approved"
        );
        await expect(panel.getByRole("row", { name: /lee Approve payments/ })).toContainText(
          "Absent on retest"
        );
        await page.getByTestId("hero-primary-cta").click();
        await expect(page).toHaveURL(/#run-locally$/);
        await expect(page.getByText(/pnpm review:access/)).toBeInViewport();
        expect(requests).toEqual([]);
      } finally {
        observer.stop();
        await trace_failure(testInfo, observer.getReport());
      }
      assert_no_browser_failures(observer.getReport());
    }
  );
}
