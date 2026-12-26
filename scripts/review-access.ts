import { prepareDecisions, readAccessReview } from "../lib/access-review";

const args = process.argv.slice(2);
const prepare = args.includes("--prepare");
const paths = args.filter((arg) => arg !== "--json" && arg !== "--prepare");
if (
  args.includes("--help") ||
  paths.length > 1 ||
  paths[0]?.startsWith("-") ||
  (prepare && (!paths[0] || args.includes("--json")))
) {
  console.error(
    "Usage: pnpm review:access [directory] [--json] or pnpm review:access --prepare DIRECTORY"
  );
  process.exitCode = args.includes("--help") ? 0 : 2;
} else {
  try {
    if (prepare) {
      const count = prepareDecisions(paths[0]);
      console.log(
        "Created decisions.csv with",
        count,
        "unreviewed grants. Run the check to see which decisions remain open."
      );
    } else {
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
          open +
            " requiring follow-up. Check export completeness and reviewer authority separately."
        );
      }
      process.exitCode = open ? 1 : 0;
    }
  } catch (error) {
    console.error(
      (error as NodeJS.ErrnoException).code === "EEXIST"
        ? "decisions.csv already exists. Nothing replaced."
        : error instanceof Error
          ? error.message
          : "Unable to read review files"
    );
    process.exitCode = 2;
  }
}
