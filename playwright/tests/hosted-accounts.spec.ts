import { expect, test } from "@playwright/test";
import {
  assert_no_browser_failures,
  inspect_console_errors,
  take_snapshot,
  trace_failure,
} from "../helpers/browser-skills";
import { SELF_HOSTING_URL } from "../../lib/config/links";

test("old account links reach private contact instructions without forwarding sign-in details", async ({
  page,
}, testInfo) => {
  const observer = inspect_console_errors(page);
  try {
    await page.goto("/auth/callback?code=expired&next=/dashboard#access_token=invalid");
    await expect(page).toHaveURL(/\/privacy#former-accounts$/);
    const notice = page.locator("#former-accounts");
    await expect(notice).toBeInViewport();
    await expect(notice).toContainText("did not erase");
    await expect(notice.getByRole("link", { name: "security@graphletter.com" })).toHaveAttribute(
      "href",
      /^mailto:security@graphletter\.com\?/
    );
    await expect(notice.getByRole("link", { name: "Host your own workspace" })).toHaveAttribute(
      "href",
      SELF_HOSTING_URL
    );
    await expect(page.locator("body")).not.toContainText("access_token");
    await take_snapshot(page, testInfo, "former-accounts");
  } finally {
    observer.stop();
    await trace_failure(testInfo, observer.getReport());
    assert_no_browser_failures(observer.getReport());
  }
});

test("the public site offers samples without sign-in, file inputs or account lookups", async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000);
  const observer = inspect_console_errors(page);
  const accountRequests: string[] = [];
  page.on("request", (req) => {
    const path = new URL(req.url()).pathname;
    if (/^\/(auth|dashboard|api\/user|api\/evidence)(\/|$)/.test(path)) accountRequests.push(path);
  });
  try {
    for (const path of ["/", "/docs", "/frameworks", "/terms", "/security", "/try"]) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByTestId("nav-logo")).toBeVisible();
      await expect(
        page.locator('a[href^="/auth"], a[href^="/dashboard"], input[type="file"]')
      ).toHaveCount(0);
    }
    await expect(page.getByTestId("demo-sample-select")).toBeVisible();
    await expect(page.getByRole("link", { name: "host Graphletter yourself" })).toHaveAttribute(
      "href",
      SELF_HOSTING_URL
    );
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByTestId("nav-mobile-toggle").click();
    const menu = page.getByRole("dialog", { name: "Navigation" });
    await expect(menu.getByRole("link", { name: "Docs" })).toBeInViewport({ ratio: 1 });
    await expect(menu.getByRole("link", { name: /sign in|sign up/i })).toHaveCount(0);
    await take_snapshot(page, testInfo, "public-menu");
    expect(accountRequests).toEqual([]);
  } finally {
    observer.stop();
    await trace_failure(testInfo, observer.getReport());
    assert_no_browser_failures(observer.getReport());
  }
});

test("workspace routes close before authentication while public endpoints remain available", async ({
  request,
}) => {
  for (const path of [
    "/auth?tab=signup&email=former%40example.invalid",
    "/dashboard/evidence",
    "/admin",
    "/profile",
    "/evidence",
    "/reports",
    "/assessments",
  ]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(303);
    const url = new URL(response.headers().location, response.url());
    expect(url.href, path).toBe(new URL("/privacy#former-accounts", response.url()).href);
  }
  for (const path of ["/api/user/profile", "/api/evidence", "/api/scf/import"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(410);
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
  expect((await request.post("/api/evidence/upload-only")).status()).toBe(410);
  expect((await request.post("/auth")).status()).toBe(410);
  expect((await request.get("/api/try-it-out/demo/quota")).status()).toBe(200);
  expect((await request.get("/api/scf/frameworks")).status()).toBe(200);
});
