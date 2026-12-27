import { expect, test } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { directory, payrollSource, type Pair } from "../../scripts/assessment-quality/cases";
import { reviewPacket } from "../../scripts/assessment-quality/review";
import { labelPacket, readAnswers, worksheet } from "../../scripts/assessment-quality/worksheet";
import {
  assert_no_browser_failures,
  inspect_console_errors,
  trace_failure,
} from "../helpers/browser-skills";

test.use({ storageState: { cookies: [], origins: [] } });

const record: Pair = {
  id: "example/TEST",
  source: "Synthetic",
  content: "Review on 1 May.\n</script><img src='https://example.invalid/'>",
  control: {
    id: "TEST",
    title: "Review",
    description: "Inspect the record",
    target_maturity_level: null,
  },
  objectives: [{ id: "first", scf_ao_id: "first", assessment_objective: "Is the date present?" }],
  maturity: { level_0_description: "No review", level_1_description: "One review" },
};
test("offline answers survive export, reload and resume without sending evidence", async ({
  page,
}, testInfo) => {
  const packet = labelPacket([record, { ...record, id: "follow-up/TEST" }]);
  const file = testInfo.outputPath("labels.html");
  await writeFile(file, worksheet(packet));
  const observer = inspect_console_errors(page);
  const network: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("file:")) network.push(r.url());
  });
  try {
    await page.goto(pathToFileURL(file).href);
    await expect(page.locator("pre")).toHaveText(record.content);
    const fields = page.getByRole("article", { name: "Decision" }).getByRole("combobox");
    await fields.first().selectOption("pass");
    await fields.last().selectOption("1");
    await page.getByLabel(/Reviewer notes/).fill("Date in first line");
    const save = async () => {
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Save answers" }).click();
      return (await download).path();
    };
    const partial = await save();
    await page.reload();
    await page.locator("#file").setInputFiles(partial);
    await expect(page.locator("#title")).toContainText("Follow up");
    await expect(page.locator("#count")).toHaveText("2 / 4 answered");
    await page.locator("#file").setInputFiles({
      name: "wrong.json",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await expect(page.getByRole("alert")).toContainText("does not match");
    await fields.first().selectOption("partial");
    await fields.last().selectOption("0");
    const answers = readAnswers(packet, JSON.parse(await readFile(await save(), "utf8")));
    expect(answers[record.id]).toEqual({
      first: "pass",
      maturity: "1",
      note: "Date in first line",
    });
    expect(answers["follow-up/TEST"]).toEqual({ first: "partial", maturity: "0" });
    expect(network).toEqual([]);
  } finally {
    observer.stop();
    await trace_failure(testInfo, observer.getReport());
    assert_no_browser_failures(observer.getReport());
  }
});

test("AI suggestions stay separate until the reviewer chooses them", async ({ page }, testInfo) => {
  const packet = labelPacket([record]);
  const file = testInfo.outputPath("assisted.html");
  const drafts = {
    fingerprint: packet.fingerprint,
    suggestions: {
      [record.id]: {
        first: { value: "pass", reason: "Dated 1 May. </script><img src=x>", lines: [1] },
        maturity: { value: "1", reason: "One dated record.", lines: [1] },
      },
    },
  };
  await writeFile(file, worksheet(packet, drafts));
  const observer = inspect_console_errors(page);
  try {
    await page.context().setOffline(true);
    await page.goto(pathToFileURL(file).href);
    await expect(page.locator("h1")).toContainText("AI-assisted");
    await expect(page.locator("img")).toHaveCount(0);
    await expect(page.locator("#count")).toHaveText("0 / 2 answered");
    await page.getByRole("button", { name: "Line 1" }).first().click();
    await expect(page.locator(".cited")).toHaveText("Review on 1 May.");
    await page.getByRole("button", { name: "Use pass" }).click();
    const verdict = page.getByLabel(/Is the date present/);
    await expect(verdict).toHaveValue("pass");
    await verdict.selectOption("partial");
    const save = async () => {
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Save answers" }).click();
      return (await download).path();
    };
    const partial = await save();
    const incomplete = JSON.parse(await readFile(partial, "utf8"));
    expect(() => readAnswers(packet, incomplete)).toThrow(/maturity/);
    await page.reload();
    await page.locator("#file").setInputFiles(partial);
    await expect(page.locator("#count")).toHaveText("1 / 2 answered");
    await page.getByRole("button", { name: "Use remaining suggestions for this case" }).click();
    const result = JSON.parse(await readFile(await save(), "utf8"));
    expect(result.referenceMode).toBe("ai-assisted");
    expect(result.draftDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(result).not.toHaveProperty("suggestions");
    expect(readAnswers(packet, result)[record.id]).toEqual({ first: "partial", maturity: "1" });
    drafts.suggestions[record.id].first.reason = "New rationale for the same rating.";
    const revised = testInfo.outputPath("revised.html");
    await writeFile(revised, worksheet(packet, drafts));
    await page.goto(pathToFileURL(revised).href);
    await page.locator("#file").setInputFiles(partial);
    await expect(page.getByRole("alert")).toContainText("does not match");
    await expect(page.locator("#count")).toHaveText("0 / 2 answered");
    expect(() => readAnswers(packet, { ...result, draftDigest: "0".repeat(64) })).toThrow(
      /different/
    );
    delete result.referenceMode;
    expect(() => readAnswers(packet, result)).toThrow(/different/);
  } finally {
    observer.stop();
    await trace_failure(testInfo, observer.getReport());
    assert_no_browser_failures(observer.getReport());
  }
});

test("a reviewer can flag a removal claim without seeing the method", async ({
  page,
}, testInfo) => {
  const packet = reviewPacket(
    [{ ...record, source: payrollSource }],
    [
      {
        pairId: record.id,
        track: "direct",
        elapsedMs: 25,
        usage: [{ inputTokens: 100, cachedInputTokens: 0, outputTokens: 15 }],
        issue: null,
        results: [
          {
            objective_id: "first",
            result: "fail",
            confidence: 0.9,
            reasoning: "The review is undated. The privilege was removed.",
            evidence_quotes: [],
          },
        ],
        maturity: { assessed_level: 0, confidence: 0.8, rationale: "Missing date." },
      },
    ]
  );
  const file = testInfo.outputPath("reviews.html");
  await writeFile(file, worksheet(packet));
  const observer = inspect_console_errors(page);
  try {
    await page.context().setOffline(true);
    await page.goto(pathToFileURL(file).href);
    const form = page.getByRole("article", { name: "Decision" });
    await expect(form).not.toContainText(/graphletter|direct|repeat/i);
    await form.getByLabel(/evidence is missing/).selectOption("yes");
    await form.getByLabel(/privilege was removed/).selectOption("removed · unsupported");
    await expect(page.locator("#count")).toHaveText("2 / 2 answered");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save answers" }).click();
    const answers = readAnswers(
      packet,
      JSON.parse(await readFile(await (await download).path(), "utf8"))
    );
    expect(answers[packet.sheets[0].id]).toEqual({
      falseMissing: "yes",
      removalClaim: "removed · unsupported",
    });
  } finally {
    observer.stop();
    await trace_failure(testInfo, observer.getReport());
    assert_no_browser_failures(observer.getReport());
  }
});

test("each draft cites its own source and starts without a reviewer decision", async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.CHECK_ASSISTED_PACKET !== "1",
    "Prepare private suggestions locally first."
  );
  await page.context().setOffline(true);
  const observer = inspect_console_errors(page);
  try {
    await page.goto(pathToFileURL(resolve(directory, "ai-assisted.html")).href + "#21");
    const jump = page.getByLabel("Case", { exact: true });
    await expect(jump).toHaveValue("20");
    for (const width of [1350, 375]) {
      await page.setViewportSize({ width, height: 875 });
      await page.getByRole("button", { name: "Line 2", exact: true }).first().click();
      await expect(page.locator(".cited").first()).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width
      );
      await page.screenshot({ path: testInfo.outputPath(`assisted-${width}.png`) });
      if (width === 375) {
        await page.getByRole("button", { name: "Back to this decision" }).click();
        await expect(page.locator(".cite").first()).toBeFocused();
      }
    }
    await page.setViewportSize({ width: 1350, height: 875 });
    for (let index = 0; index < (await jump.locator("option").count()); index++) {
      await jump.selectOption({ index });
      const complete = await page.locator(".decision").evaluateAll((questions) =>
        questions.every((q) => {
          const links = Array.from(q.querySelectorAll<HTMLButtonElement>(".cite"));
          return (
            q.querySelector("select")?.value === "" &&
            links.length > 0 &&
            links.every((link) => {
              link.click();
              const n = link.textContent?.split(" ")[1];
              return !!document.querySelector(`.cited[data-number="${n}"]`)?.textContent?.trim();
            })
          );
        })
      );
      expect(complete).toBe(true);
    }
    await expect(page.locator("#count")).toHaveText("0 / 168 answered");
  } finally {
    observer.stop();
    await trace_failure(testInfo, observer.getReport());
    assert_no_browser_failures(observer.getReport());
  }
});

test("prepared reviewer packet is readable offline on both screen sizes", async ({
  page,
}, testInfo) => {
  test.skip(process.env.CHECK_PREPARED_PACKET !== "1", "Prepare the public sources locally first.");
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(resolve(directory, "labels.html")).href);
  await expect(page.locator("#text")).toContainText("Okta");
  await expect(page.locator("#count")).toContainText("0 / 168");
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 850 });
    await page.reload();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width
    );
    await page.screenshot({ path: testInfo.outputPath(`packet-${width}.png`) });
  }
  await page.getByLabel("Case", { exact: true }).selectOption({ index: 23 });
  await expect(page.locator("#text")).toContainText("retest.csv");
  await expect(page.locator("#title")).toContainText("IAC-17");
});
