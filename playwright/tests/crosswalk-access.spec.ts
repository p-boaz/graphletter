import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { inspectConsoleErrors } from "../helpers/observability";

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
let frameworks: string[];

test.beforeAll(async () => {
  const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await service
    .from("framework_crosswalk")
    .select("source_framework,target_framework")
    .limit(1);
  expect(error).toBeNull();
  expect(data).toHaveLength(1);
  frameworks = [data![0].source_framework, data![0].target_framework];
});

test("crosswalk search rejects signed-out requests", async ({ playwright, baseURL }) => {
  const anonymous = await playwright.request.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  try {
    const response = await anonymous.post("/api/enhanced/search", {
      data: { query: "crosswalk", search_type: "crosswalk", frameworks },
    });
    expect(response.status()).toBe(401);
  } finally {
    await anonymous.dispose();
  }
});

test("signed-in browser search returns framework mappings", async ({ page }) => {
  const observations = inspectConsoleErrors(page);
  await page.goto("/dashboard");
  const result = await page.evaluate(async (pair) => {
    const response = await fetch("/api/enhanced/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "crosswalk", search_type: "crosswalk", frameworks: pair }),
    });
    return { status: response.status, body: await response.json() };
  }, frameworks);
  expect(result.status).toBe(200);
  expect(result.body.success).toBe(true);
  expect(result.body.results.length).toBeGreaterThan(0);
  for (const row of result.body.results) {
    expect(row.source_framework).toBe(frameworks[0]);
    expect(row.target_framework).toBe(frameworks[1]);
  }
  // Review the endpoint under test without treating expected permission probes as UI errors.
  expect(
    observations.getReport().failedResponses.filter((r) => r.url.includes("/api/enhanced/search"))
  ).toEqual([]);
});

test("direct API-role reads are denied after the access migration", async ({ playwright }) => {
  test.skip(
    process.env.CROSSWALK_ACCESS_RESTRICTED !== "1",
    "Run after applying the grants migration"
  );
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email: process.env.QA_USER_EMAIL!,
    password: process.env.QA_USER_PASSWORD!,
  });
  expect(error).toBeNull();
  expect(Boolean(data.session)).toBe(true);
  const probe = await playwright.request.newContext({ storageState: { cookies: [], origins: [] } });
  try {
    const roleHeaders: Record<string, string>[] = [
      { apikey: anonKey },
      { apikey: anonKey, Authorization: `Bearer ${data.session!.access_token}` },
    ];
    for (const headers of roleHeaders) {
      const response = await probe.get(
        `${url}/rest/v1/framework_crosswalk?select=source_framework&limit=0`,
        {
          headers,
        }
      );
      expect([401, 403]).toContain(response.status());
      expect((await response.json()).code).toBe("42501");
    }
  } finally {
    await probe.dispose();
  }
});
