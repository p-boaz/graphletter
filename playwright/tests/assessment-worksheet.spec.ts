import { expect, test } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { directory, type Pair } from "../../scripts/assessment-quality/cases";
import { labelPacket, readAnswers, worksheet } from "../../scripts/assessment-quality/worksheet";
import {
  assert_no_browser_failures,
  inspect_console_errors,
  trace_failure,
} from "../helpers/browser-skills";

test.use({ storageState: { cookies: [], origins: [] } });

test("offline answers survive export, reload and resume without sending evidence", async ({
  page,
}, testInfo) => {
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
