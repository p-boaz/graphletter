"use client";

import { Download } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AccessReview } from "@/lib/access-review";

const stages = [
  { name: "Policy", file: "policy.txt" },
  { name: "Export", file: "grants.csv" },
  { name: "Review", file: "decisions.csv" },
  { name: "Retest", file: "retest.csv" },
] as const;

function date(value: string) {
  return new Date(value + "T12:00:00Z").toLocaleDateString("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AccessReviewExample({ policy, report }: { policy: string; report: AccessReview }) {
  const removal = report.results.find((row) => row.review?.decision === "remove");
  const { retestedOn } = report;
  if (!removal?.review || !retestedOn || report.results.some((row) => !row.review)) {
    throw new Error("Incomplete access review example");
  }
  const decision = removal.review;

  return (
    <article
      id="access-review"
      aria-labelledby="access-review-title"
      className="ft-paper min-w-0 scroll-mt-28 rounded-sm border border-slate-200 shadow-[0_12px_32px_-16px_rgba(15,23,42,0.22)]"
    >
      <header className="px-4 pt-5 sm:px-7 sm:pt-7">
        <div className="ft-mono flex flex-wrap justify-between gap-2 text-xs text-slate-600">
          <span>SCF IAC-17</span>
          <span>Synthetic example</span>
        </div>
        <h2 id="access-review-title" className="mt-3 text-3xl font-bold tracking-tight">
          {report.system} access review
        </h2>
      </header>
      <Tabs defaultValue="Review" className="mt-4">
        <TabsList
          aria-label="Review evidence"
          className="grid h-auto w-full grid-cols-4 rounded-none border-b border-slate-200 bg-transparent px-2 py-0 sm:px-5"
        >
          {stages.map(({ name }) => (
            <TabsTrigger
              key={name}
              value={name}
              className="rounded-none border-b-[3px] border-transparent px-1 py-3 text-slate-600 data-[state=active]:border-orange-500 data-[state=active]:bg-orange-50 data-[state=active]:font-semibold data-[state=active]:shadow-none"
            >
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        {stages.map(({ name, file }) => (
          <TabsContent key={name} value={name} className="mt-0">
            <div className="px-4 py-5 sm:min-h-72 sm:px-7">
              {name === "Policy" ? (
                <>
                  <blockquote className="ft-serif border-l-[3px] border-ft-pink pl-4 text-xl leading-relaxed">
                    {policy}
                  </blockquote>
                  <p className="mt-6 text-sm leading-relaxed text-slate-700">
                    The policy defines who reviews access and how often. Ask for the account list
                    and the decisions from this quarter.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm text-slate-600">
                    {name === "Export" && "Original permissions · " + date(report.asOf)}
                    {name === "Review" &&
                      "Reviewed by " + decision.reviewer + " · " + date(decision.reviewed_on)}
                    {name === "Retest" && "Follow-up export · " + date(retestedOn)}
                  </p>
                  <table className="mt-3 w-full text-left text-[13px] sm:text-sm">
                    <thead className="text-xs text-slate-600">
                      <tr>
                        <th scope="col" className="pb-2 pr-2">
                          Account
                        </th>
                        <th scope="col" className="pb-2 pr-2">
                          Privilege
                        </th>
                        {name !== "Export" && (
                          <th scope="col" className="pb-2 text-right">
                            {name === "Review" ? "Decision" : "Result"}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 border-y border-slate-200">
                      {report.results.map((row) => (
                        <tr key={JSON.stringify([row.account, row.privilege])}>
                          <td className="ft-mono py-2.5 pr-2 text-xs">{row.account}</td>
                          <td className="py-2.5 pr-2">{row.privilege}</td>
                          {name === "Review" && (
                            <td className="py-2.5 text-right">
                              {row.review?.decision === "remove" ? (
                                <mark className="bg-ft-cream px-1 font-semibold text-orange-900">
                                  Remove
                                </mark>
                              ) : (
                                "Keep"
                              )}
                            </td>
                          )}
                          {name === "Retest" && <td className="py-2.5 text-right">{row.status}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="mt-4 border-l-[3px] border-ft-pink pl-3 text-sm leading-relaxed text-slate-700">
                    {name === "Export" &&
                      "One account can have several privileges. Ask the owner to justify each one, including service account access."}
                    {name === "Review" && (
                      <p>
                        <strong>
                          {decision.ticket} · {decision.reason}.
                        </strong>{" "}
                        The owner requested removal. Check the retest to see whether the privilege
                        disappeared.
                      </p>
                    )}
                    {name === "Retest" && (
                      <p>
                        <strong>
                          The export {removal.present ? "still lists" : "no longer lists"} “
                          {removal.privilege}” for {removal.account}.
                        </strong>{" "}
                        Verify the export covers all access paths before closing {decision.ticket}.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
            <a
              href={"/samples/access-review/" + file}
              download
              className="ft-mono flex items-center gap-2 border-t border-slate-200 px-4 py-4 text-xs text-slate-700 underline-offset-4 hover:underline sm:px-7"
            >
              <Download aria-hidden className="size-4" /> Download {file}
            </a>
          </TabsContent>
        ))}
      </Tabs>
    </article>
  );
}
