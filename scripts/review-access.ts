import { readAccessReview } from "../lib/access-review";

const args = process.argv.slice(2);
const paths = args.filter((arg) => arg !== "--json");
if (args.includes("--help") || paths.length > 1 || paths[0]?.startsWith("-")) {
  console.error("Usage: pnpm review:access [directory] [--json]");
  process.exitCode = args.includes("--help") ? 0 : 2;
} else {
  try {
    const report = readAccessReview(paths[0] ?? "public/samples/access-review");
    const open = report.results.filter((row) => row.followUp).length;
    if (args.includes("--json")) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(paths[0] ? "Access review" : "Access review (synthetic example)");
      console.log(report.system, "·", report.asOf, "· Retest:", report.retestedOn ?? "none");
      for (const row of report.results) {
        console.log(
          [row.account, row.privilege, row.status, row.review?.ticket].filter(Boolean).join(" | ")
        );
      }
      console.log(
        open + " requiring follow-up. Check export completeness and reviewer authority separately."
      );
    }
    process.exitCode = open ? 1 : 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Unable to read review files");
    process.exitCode = 2;
  }
}
