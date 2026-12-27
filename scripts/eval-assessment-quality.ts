import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { SCF_EDITION } from "../lib/scf/catalog-stats";
import { digest, directory, loadPairs, prepareSources } from "./assessment-quality/cases";
import { approvedBudget, projection } from "./assessment-quality/protocol";
import { checkedTrials, reviewPacket } from "./assessment-quality/review";
import { markdown, score } from "./assessment-quality/score";
import { labelPacket, readAnswers, worksheet } from "./assessment-quality/worksheet";

const usage = `pnpm eval:assessment prepare [--drafts FILE] | estimate | validate --labels FILE | review --id NAME
  run --id NAME --labels FILE --plan CODE --approve-usd AMOUNT
  score --id NAME --reviews FILE`;
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const encode = (object: unknown) => JSON.stringify(object, null, 2) + "\n";

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      drafts: { type: "string" },
      labels: { type: "string" },
      reviews: { type: "string" },
      id: { type: "string" },
      plan: { type: "string" },
      "approve-usd": { type: "string" },
    },
  });
  const [command] = positionals;
  if (
    positionals.length !== 1 ||
    (values.drafts !== undefined && command !== "prepare") ||
    !["prepare", "estimate", "validate", "run", "review", "score"].includes(command)
  )
    throw new Error(usage);
  if (command === "prepare") await prepareSources();
  const pairs = loadPairs();
  const packet = labelPacket(pairs);
  if (command === "prepare") {
    const drafts = values.drafts === undefined ? undefined : read(values.drafts);
    const path = join(directory, drafts === undefined ? "labels.html" : "ai-assisted.html");
    writeFileSync(path, worksheet(packet, drafts));
    console.log(`Prepared ${pairs.length} cases in ${path}. No model requests.`);
    return;
  }
  if (command === "validate") {
    if (!values.labels) throw new Error(usage);
    const labels = read(values.labels);
    readAnswers(packet, labels);
    console.log(
      "Complete reference decisions for",
      pairs.length,
      "cases.",
      labels.referenceMode ?? "Manual worksheet."
    );
    return;
  }
  const plan = {
    ...projection(pairs),
    edition: SCF_EDITION,
    revision: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  };
  const code = digest(JSON.stringify(plan)).slice(0, 12);
  if (command === "estimate") {
    console.log(encode({ ...plan, plan: code }));
    return;
  }
  if (!values.id || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(values.id))
    throw new Error("Use a new short lowercase --id for each run.");
  const folder = join(directory, values.id);
  const resultFile = join(folder, "results.jsonl");
  const recordFile = join(folder, "run.json");
  if (command === "run") {
    if (values.plan !== code)
      throw new Error("Review pnpm eval:assessment estimate and supply its current --plan code.");
    const budget = approvedBudget(values["approve-usd"], plan);
    if (!values.labels)
      throw new Error("Complete the human worksheet first and supply --labels FILE.");
    const labels = read(values.labels);
    readAnswers(packet, labels);
    if (existsSync(folder)) throw new Error("Run already exists. No calls made.");
    if (existsSync(".env.local")) process.loadEnvFile(".env.local");
    const { runJobs } = await import("./assessment-quality/runner");
    mkdirSync(folder, { recursive: false });
    writeFileSync(recordFile, encode({ plan, budget, labels, started: new Date().toISOString() }), {
      flag: "wx",
    });
    const spent = await runJobs(pairs, budget, (row) => {
      appendFileSync(resultFile, JSON.stringify(row) + "\n");
      console.log(row.track, row.pairId, row.issue ?? "recorded");
    });
    console.log("Cost from reported tokens in USD", spent.toFixed(5));
  }
  const record = read(recordFile);
  if (JSON.stringify(record.plan) !== JSON.stringify(plan))
    throw new Error("Use the same revision, catalog and sources as the recorded run.");
  const labels = readAnswers(packet, record.labels);
  const trials = checkedTrials(
    pairs,
    readFileSync(resultFile, "utf8")
      .trimEnd()
      .split("\n")
      .map((line) => JSON.parse(line))
  );
  const reviews = reviewPacket(pairs, trials);
  if (command === "run" || command === "review") {
    if (!reviews.sheets.length) throw new Error("No results for review. Inspect the failed rows.");
    writeFileSync(join(folder, "reviews.html"), worksheet(reviews));
    console.log("Review the anonymous outputs in", join(folder, "reviews.html"));
    return;
  }
  if (!values.reviews) throw new Error(usage);
  const answers = readAnswers(reviews, read(values.reviews));
  const report = score(pairs, trials, labels, answers, record.labels.referenceMode);
  writeFileSync(
    join(folder, "report.json"),
    encode({ plan, started: record.started, draftDigest: record.labels.draftDigest, report })
  );
  writeFileSync(
    join(folder, "ratings.json"),
    encode({ fingerprint: reviews.fingerprint, answers })
  );
  const provenance = `Revision ${plan.revision} · SCF ${plan.edition} · ${plan.rates.model} · ${plan.assessment_contract_version} · ${record.started}\n`;
  writeFileSync(join(folder, "report.md"), markdown(report) + "\n" + provenance);
  console.log("Draft report in", folder);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Could not process the worksheet");
  process.exitCode = 1;
});
