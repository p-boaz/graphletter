import { expect, test } from "@playwright/test";
import {
  assert_no_browser_failures,
  inspect_console_errors,
  take_snapshot,
  trace_failure,
} from "../helpers/browser-skills";
import { FRAMEWORK_COUNT, SCF_EDITION } from "../../lib/scf/catalog-stats";
import { DEMO_TIMEOUT_MS } from "../../lib/demo/demo-registry";
import { workspaceEnabled } from "../../lib/config/deployment";
import { SELF_HOSTING_URL } from "../../lib/config/links";

// Keep these tests signed out on both kinds of deployment.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("landing hero", () => {
  test("leads with the local review and keeps the live assessment available", async ({ page }) => {
    await page.goto("/");
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toContainText(/compliance|evidence|framework/i);
    await expect(h1).not.toHaveText("Graphletter");
    const primary = page.getByTestId("hero-primary-cta");
    await expect(primary).toBeVisible();
    await expect(primary).toHaveAttribute("href", "#run-locally");
    await expect(page.getByRole("link", { name: "Try a live AI assessment" })).toHaveAttribute(
      "href",
      "/try"
    );
  });

  test("landing page ends with a CTA above the footer", async ({ page }) => {
    await page.goto("/");
    const closer = page.getByTestId("landing-closing-cta");
    await closer.scrollIntoViewIfNeeded();
    await expect(closer.getByRole("link", { name: /try it/i })).toHaveAttribute("href", "/try");
  });

  test("footer shows the lean link row", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByRole("link", { name: "Frameworks" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Research" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "GitHub" })).toBeVisible();
    await expect(footer.getByRole("link", { name: /hello@graphletter\.com/ })).toHaveCount(0);
  });
});

test.describe("404 page", () => {
  test("shows nav, brand, and a back-home link", async ({ page }) => {
    const res = await page.goto("/does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.getByTestId("nav-logo")).toBeVisible();
    await expect(page.getByRole("heading", { name: /page not found/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /return home/i })).toHaveAttribute("href", "/");
  });
});

test.describe("frameworks list", () => {
  test("version suffix renders as 'rev5', never 'vrev5'", async ({ page }) => {
    await page.goto("/frameworks");
    const text = await page.getByTestId("framework-card-title").first().innerText();
    expect(text).not.toMatch(/vrev\d/i);
    expect(text).not.toMatch(/vv\d/);
  });
});

test.describe("self-hosted accounts", () => {
  test.skip(!workspaceEnabled(), "The public site has no account forms");
  test("shows the site navigation and footer", async ({ page }) => {
    await page.goto("/auth");
    await expect(page.getByTestId("nav-logo")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
  });
  test("a failed signup restores email and name without restoring a password", async ({ page }) => {
    // Visit the error redirect directly so this test never submits a registration.
    await page.goto(
      "/auth?tab=signup&error=We+could+not+create+your+account.+Please+try+again.&name=Test+User&email=tester%40example.com"
    );
    await expect(page.getByTestId("auth-tab-signup")).toHaveAttribute("data-state", "active");
    await expect(page.getByTestId("signup-name-input")).toHaveValue("Test User");
    await expect(page.getByTestId("signup-email-input")).toHaveValue("tester@example.com");
    await expect(page.getByTestId("signup-password-input")).toHaveValue("");
    await expect(page.getByTestId("auth-error")).toContainText(/could not/i);
  });

  test("signup tab shows password minimum and Terms copy", async ({ page }) => {
    await page.goto("/auth?tab=signup");
    const signupPanel = page.getByRole("tabpanel", { name: "Sign Up" });
    await expect(signupPanel.getByTestId("signup-password-hint")).toContainText(/8/);
    await expect(signupPanel.getByTestId("signup-terms")).toContainText(/Terms/i);
    await expect(
      signupPanel.getByTestId("signup-terms").getByRole("link", { name: /Terms/i })
    ).toHaveAttribute("href", "/terms");
  });
});

const demoMock = {
  success: true,
  sample: {
    id: "gov-charter",
    label: "Cybersecurity Program Charter",
    scfControlId: "GOV-01",
  },
  assessment: {
    id: "demo-result-1",
    scf_control_id: "GOV-01",
    control_title: "Cybersecurity & Data Protection Governance Program",
    control_description: "Mock control",
    overall_result: "partial",
    overall_confidence: 0.86,
    summary: "Mock summary",
    objective_results: [
      {
        scf_ao_id: "GOV-01.A1",
        assessment_objective: "Objective 1",
        result: "pass",
        confidence: 0.9,
        reasoning: "Passed",
        evidence_quotes: [{ text: "The board ratifies the charter.", supports: "Board approval" }],
      },
      {
        scf_ao_id: "GOV-01.A2",
        assessment_objective: "Objective 2",
        result: "fail",
        confidence: 0.82,
        reasoning: "Failed",
      },
      {
        scf_ao_id: "GOV-01.A3",
        assessment_objective: "Objective 3",
        result: "pass",
        confidence: 0.9,
        reasoning: "Passed",
      },
      {
        scf_ao_id: "GOV-01.A4",
        assessment_objective: "Objective 4",
        result: "fail",
        confidence: 0.82,
        reasoning: "Failed",
      },
      {
        scf_ao_id: "GOV-01.A5",
        result: "not_applicable",
        confidence: 0.86,
        reasoning: "Outside this scope",
      },
    ],
    ai_generated: true,
  },
};

test.describe("try-it-out results UI", () => {
  test("headline shows pass count before confidence", async ({ page }) => {
    await page.route("**/api/try-it-out/demo", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(demoMock),
      })
    );
    await page.goto("/try");
    await page.getByTestId("demo-sample-select").click();
    await page.getByRole("option", { name: /Cybersecurity Program Charter/ }).click();
    await page.getByTestId("demo-run-button").click();
    const headline = page.getByTestId("demo-results-headline");
    await expect(headline).toContainText("2 of 4");
    await expect(headline).toContainText("PARTIAL");
    await expect(headline).toContainText("50%");
    await expect(page.locator("blockquote")).toContainText("The board ratifies the charter.");
    await expect(page.getByRole("button", { name: "Try another document" })).toHaveCount(1);
    await expect(page.getByTestId("demo-results-confidence")).toContainText("86%");
    await expect(
      page.getByRole("link", { name: "Compare with the full source document" })
    ).toHaveAttribute("href", "/samples/sample-cybersecurity-charter.txt");
    if (!workspaceEnabled()) {
      await expect(
        page.getByRole("link", { name: "Run Graphletter on your own infrastructure" })
      ).toHaveAttribute("href", SELF_HOSTING_URL);
      await expect(page.locator('a[href^="/auth"]')).toHaveCount(0);
    }
  });

  test("renders exactly one card per control (no duplicate)", async ({ page }) => {
    await page.route("**/api/try-it-out/demo", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(demoMock),
      })
    );
    await page.goto("/try");
    await page.getByTestId("demo-sample-select").click();
    await page.getByRole("option", { name: /Cybersecurity Program Charter/ }).click();
    await page.getByTestId("demo-run-button").click();
    const cards = page.getByTestId("assessment-result-card");
    await expect(cards).toHaveCount(1);
  });
});

test.describe("try-it-out request handling", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/try-it-out/demo/quota", (route) =>
      route.fulfill({ json: { remaining: 2, max: 3 } })
    );
  });

  test("does not invent progress and ignores results after stopping", async ({ page }) => {
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/try-it-out/demo", async (route) => {
      await waiting;
      await route.fulfill({ json: demoMock });
    });
    await page.goto("/try");
    await page.getByTestId("demo-sample-select").click();
    await page.getByRole("option", { name: /Cybersecurity Program Charter/ }).click();
    await page.getByTestId("demo-sample-expand").click();
    await expect(page.getByTestId("demo-sample-content")).toContainText(/cybersecurity/i);
    await page.getByTestId("demo-run-button").click();
    await expect(page.getByTestId("demo-waiting")).toContainText("GOV-01");
    await expect(page.getByTestId("demo-sample-expand")).toBeVisible();
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "See the instant access review" })).toHaveAttribute(
      "href",
      "/#access-review"
    );
    await page.getByRole("button", { name: "Stop waiting" }).click();
    release();
    await expect(page.getByTestId("demo-sample-select")).toBeVisible();
    await expect(page.getByTestId("demo-results-headline")).toHaveCount(0);
  });

  test("times out and offers the instant example even when the server never responds", async ({
    page,
  }) => {
    await page.clock.install();
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/try-it-out/demo", async (route) => {
      await waiting;
      await route.abort();
    });
    await page.goto("/try");
    await page.getByTestId("demo-sample-select").click();
    await page.getByRole("option", { name: /Cybersecurity Program Charter/ }).click();
    await page.getByTestId("demo-run-button").click();
    await expect(page.getByTestId("demo-waiting")).toBeVisible();
    await page.clock.fastForward(DEMO_TIMEOUT_MS + 6000);
    await expect(page.getByRole("alert").filter({ hasText: "timed out" })).toBeVisible();
    release();
    await page.getByRole("link", { name: "See the instant access review" }).click();
    await expect(page.getByRole("article", { name: "Payroll access review" })).toBeInViewport();
  });

  test("a withheld verdict shows the questions and source without a grade", async ({
    page,
  }, testInfo) => {
    const observer = inspect_console_errors(page);
    try {
      await page.route("**/api/try-it-out/demo", (route) =>
        route.fulfill({
          json: {
            success: false,
            review: [
              {
                id: "GOV-01_A01",
                question: "Review the charter.",
                reason: "No matching source quote",
                excerpts: [],
              },
              {
                id: "GOV-01_A02",
                question: "Check the date.",
                reason: null,
                excerpts: ["The board ratifies the charter."],
              },
            ],
          },
        })
      );
      await page.goto("/try");
      await page.getByTestId("demo-sample-select").click();
      await page.getByRole("option", { name: /Cybersecurity Program Charter/ }).click();
      await page.getByTestId("demo-run-button").click();
      const view = page.getByTestId("demo-source-review");
      await expect(view).toContainText("Review needed · GOV-01");
      await expect(view.getByRole("article").first()).toContainText("No matching source quote");
      await expect(view.getByRole("blockquote")).toContainText("The board ratifies the charter.");
      await expect(view.getByRole("link")).toHaveAttribute(
        "href",
        "/samples/sample-cybersecurity-charter.txt"
      );
      await expect(view).not.toContainText(/confidence|PARTIAL|maturity|[0-9]%/);
      await expect(page.getByTestId("demo-results-headline")).toHaveCount(0);
      await view.getByRole("button", { name: "Try another document" }).click();
      await expect(view).toHaveCount(0);
      await expect(page.getByTestId("demo-run-button")).toBeDisabled();
    } finally {
      observer.stop();
      await trace_failure(testInfo, observer.getReport());
      assert_no_browser_failures(observer.getReport());
    }
  });

  test("after a service failure the visitor can choose a different sample", async ({ page }) => {
    await page.route("**/api/try-it-out/demo", (route) =>
      route.fulfill({ status: 502, json: { error: "Missing source quotes" } })
    );
    await page.goto("/try");
    await page.getByTestId("demo-sample-select").click();
    await page.getByRole("option", { name: /Cybersecurity Program Charter/ }).click();
    await page.getByTestId("demo-run-button").click();
    await expect(page.getByText("Missing source quotes")).toBeVisible();
    await page.getByRole("button", { name: "Choose a sample" }).click();
    await expect(page.getByTestId("demo-run-button")).toBeDisabled();
  });
});

test("live sample shows its actual source quotes", async ({ page }, testInfo) => {
  test.skip(
    process.env.RUN_LIVE_DEMO !== "1",
    "Explicit opt-in only. Uses the configured provider and one demo run."
  );
  test.setTimeout(DEMO_TIMEOUT_MS + 30000);
  const observer = inspect_console_errors(page);
  try {
    await page.goto("/try");
    await page.getByTestId("demo-sample-select").click();
    await page.getByRole("option", { name: /Cryptographic Key Management/ }).click();
    await page.getByTestId("demo-sample-expand").click();
    const source = await page.getByTestId("demo-sample-content").innerText();
    const response = page.waitForResponse((r) => r.url().endsWith("/api/try-it-out/demo"), {
      timeout: DEMO_TIMEOUT_MS + 10000,
    });
    await page.getByTestId("demo-run-button").click();
    const result = await response;
    expect(result.status()).toBe(200);
    const data = await result.json();
    const headline = page.getByTestId("demo-results-headline");
    if (data.success === false) {
      expect(data.assessment).toBeUndefined();
      expect(data.review).toHaveLength(6);
      const review = page.getByTestId("demo-source-review");
      await expect(review).toContainText("Review needed · CRY-09");
      await expect(review.getByRole("article")).toHaveCount(6);
      await expect(headline).toHaveCount(0);
      for (const row of data.review) {
        expect(Object.keys(row).sort()).toEqual(["excerpts", "id", "question", "reason"]);
        for (const text of row.excerpts) expect(source).toContain(text);
      }
    } else {
      expect(data.success).toBe(true);
      await expect(headline).toContainText("CRY-09");
      expect(data.assessment.maturity_assessment).toBeTruthy();
      expect(data.assessment.objective_results).toHaveLength(6);
    }
    const quotes = await page.locator("blockquote").allTextContents();
    if (data.success) expect(quotes.length).toBeGreaterThan(0);
    else
      expect(quotes.length).toBe(
        data.review.flatMap((r: { excerpts: string[] }) => r.excerpts).length
      );
    for (const quote of quotes) expect(source).toContain(quote.slice(1, -1));
    await take_snapshot(page, testInfo, "live-demo");
  } finally {
    observer.stop();
    await trace_failure(testInfo, observer.getReport());
    assert_no_browser_failures(observer.getReport());
  }
});

test.describe("try-it-out intro + quota", () => {
  test("does not render the Live Workflow block", async ({ page }) => {
    await page.goto("/try");
    await expect(page.getByRole("heading", { name: /Live Workflow/i })).toHaveCount(0);
  });

  test("runs-remaining badge appears when the server provides quota", async ({ page }) => {
    await page.route("**/api/try-it-out/demo/quota", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ remaining: 2, max: 3 }),
      })
    );
    await page.goto("/try");
    await expect(page.getByTestId("demo-runs-remaining")).toContainText("2 of 3");
  });
});

test.describe("frameworks list filter & closer", () => {
  test("family filter narrows the list", async ({ page }) => {
    await page.goto("/frameworks");
    await expect.poll(() => page.getByTestId("framework-card-title").count()).toBeGreaterThan(10);
    const initial = await page.getByTestId("framework-card-title").count();
    await page.getByTestId("family-filter-NIST").click();
    await expect(page.getByTestId("family-filter-NIST")).toHaveAttribute("data-state", "active");
    const narrowed = await page.getByTestId("framework-card-title").count();
    expect(narrowed).toBeLessThan(initial);
    expect(narrowed).toBeGreaterThan(0);
  });

  test("does not expose a 'Request a framework' mailto CTA", async ({ page }) => {
    await page.goto("/frameworks");
    await expect(page.getByTestId("frameworks-missing-cta")).toHaveCount(0);
  });
});

test.describe("docs page", () => {
  test("pipeline diagram renders all 6 step labels", async ({ page }) => {
    await page.goto("/docs");
    const diagram = page.getByTestId("pipeline-diagram");
    for (const label of [
      "Upload",
      "Read",
      "Match to controls",
      "AI assess",
      "Score",
      "Coverage report",
    ]) {
      await expect(diagram).toContainText(label);
    }
  });
});

test.describe("research page", () => {
  test("topics use only active|planned|shipped statuses (no 'Framework')", async ({ page }) => {
    await page.goto("/research");
    const badges = await page.getByTestId("research-status-badge").allInnerTexts();
    expect(badges.length).toBeGreaterThan(0);
    for (const b of badges) {
      expect(["Active", "Planned", "Shipped"]).toContain(b);
    }
  });

  test("closes with a GitHub discussion CTA, not a mailto", async ({ page }) => {
    await page.goto("/research");
    const cta = page.getByTestId("research-contact-cta");
    await cta.scrollIntoViewIfNeeded();
    await expect(cta).toBeVisible();
    await expect(cta.getByRole("link")).toHaveAttribute("href", /github\.com/);
    await expect(cta.getByRole("link")).not.toHaveAttribute("href", /^mailto:/);
  });
});

test.describe("mobile nav", () => {
  test("only self-hosted workspaces offer accounts in the menu", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    const trigger = page.getByTestId("nav-mobile-toggle");
    await trigger.click();
    await expect(page.getByTestId("nav-mobile-github")).toBeVisible();
    if (!workspaceEnabled()) {
      await expect(page.getByRole("dialog").locator('a[href^="/auth"]')).toHaveCount(0);
      return;
    }
    await expect(page.getByTestId("nav-mobile-signin")).toHaveAttribute("href", "/auth");
    await expect(page.getByTestId("nav-mobile-signup")).toHaveAttribute("href", "/auth?tab=signup");
  });
});

test.describe("legal placeholder pages", () => {
  for (const path of ["/privacy", "/terms"] as const) {
    test(`${path} loads with 200 and shows draft banner`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByText(/draft/i).first()).toBeVisible();
    });
  }
});

test("per-page titles are distinct", async ({ page }) => {
  const paths = ["/", "/docs", "/research", "/try", "/privacy", "/terms"];
  if (workspaceEnabled()) paths.push("/auth");
  const titles: string[] = [];
  for (const path of paths) {
    await page.goto(path);
    titles.push(await page.title());
  }
  expect(new Set(titles).size).toBe(titles.length);
});

test("public disclosures agree about stored uploads and provider access", async ({
  page,
}, testInfo) => {
  const observer = inspect_console_errors(page);
  try {
    const explanations: string[] = [];
    for (const path of ["/privacy", "/security"]) {
      await page.goto(path);
      const section = page.getByTestId("evidence-handling");
      await expect(section).toBeVisible();
      await expect(section).toContainText("Files remain in storage after assessment");
      await expect(section).toContainText("extracted text or the image itself");
      await expect(section).toContainText("pnpm review:access");
      await expect(page.locator("body")).not.toContainText(
        /never your raw files|aren't retained|not kept beyond/i
      );
      explanations.push(await section.innerText());
    }
    expect(explanations[0]).toEqual(explanations[1]);
    await page.goto("/docs");
    await expect(page.getByRole("link", { name: "payroll access review" })).toHaveAttribute(
      "href",
      "/#access-review"
    );
    await expect(page.locator("body")).toContainText("SCF " + SCF_EDITION);
    await expect(page.locator("body")).toContainText("This number does not measure accuracy.");
    await page.goto("/research");
    await expect(page.getByTestId("research-topic-control-graph-modeling")).toContainText(
      `SCF ${SCF_EDITION} for ${FRAMEWORK_COUNT} supported frameworks`
    );
  } finally {
    observer.stop();
    await trace_failure(testInfo, observer.getReport());
    assert_no_browser_failures(observer.getReport());
  }
});
