import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { reviewAccess } from "./access-review";

const sample = (file: string) =>
  readFileSync("public/samples/access-review/" + file + ".csv", "utf8");
const files = {
  grants: sample("grants"),
  decisions: sample("decisions"),
  retest: sample("retest"),
};

test("retests the exact privilege, not just the account or the ticket", () => {
  const report = reviewAccess(files);
  const removed = report.results.find((row) => row.review?.decision === "remove");
  assert.equal(removed?.status, "Absent on retest");
  assert.equal(removed?.review?.ticket, "IT-184");
  assert.ok(report.results.some((row) => row.account === removed?.account && row.present));
  assert.ok(report.results.every((row) => !row.followUp));

  const pending = reviewAccess({ ...files, retest: undefined });
  assert.equal(pending.results.find((row) => row.followUp)?.status, "Retest needed");
  const stillGranted = reviewAccess({
    ...files,
    retest: files.grants.replaceAll("09-21", "09-24"),
  });
  assert.equal(stillGranted.results.find((row) => row.followUp)?.status, "Still granted");
});

test("keeps missing decisions, unexpected removals and new privileges visible", () => {
  const report = reviewAccess({
    ...files,
    decisions: files.decisions
      .split("\n")
      .filter((line) => !line.includes("View reports"))
      .join("\n"),
    retest: files.retest.replace("svc-archive", "svc-new"),
  });
  assert.deepEqual(
    report.results.filter((row) => row.followUp).map((row) => row.status),
    ["Missing decision", "Unexpected absence", "New grant"]
  );
});

test("accepts reordered records, quoted reasons, leading BOM and CRLF", () => {
  const [header, ...rows] = files.retest.trim().split("\n");
  const report = reviewAccess({
    ...files,
    decisions:
      "\uFEFF" +
      files.decisions
        .replace("Temporary cover ended", '"Cover ended, remove"')
        .replaceAll("\n", "\r\n"),
    retest: [header, ...rows.reverse()].join("\n"),
  });
  assert.equal(
    report.results.find((row) => row.review?.ticket)?.review?.reason,
    "Cover ended, remove"
  );
});

test("rejects ambiguous, incomplete or incomparable exports", () => {
  for (const [name, content, message] of [
    ["grants", files.grants.replace("as_of", "system"), /duplicate columns/],
    ["grants", files.grants.replace("09-21", "09-20"), /mixed snapshot/],
    ["grants", files.grants.replace("09-21", "02-31"), /as_of/],
    ["decisions", files.decisions + files.decisions.split("\n")[1], /duplicate account/],
    ["decisions", files.decisions.replace("lee", "other"), /outside/],
    ["decisions", files.decisions.replace("09-22", "09-19"), /predates/],
    ["decisions", files.decisions.replace("IT-184", ""), /ticket/],
    ["decisions", files.decisions.replace("A. Ruiz", ""), /reviewer/],
    ["decisions", files.decisions.replace("keep", "maybe"), /decision/],
    ["retest", files.retest.replaceAll("09-24", "09-22"), /after/],
    ["retest", files.retest.replace("09-24", "09-23"), /mixed snapshot/],
    ["retest", files.retest.replace("Payroll", "Inventory"), /same system/],
    ["retest", files.retest.split("\n")[0], /nonempty/],
  ] as const) {
    assert.throws(() => reviewAccess({ ...files, [name]: content }), message);
  }
});
