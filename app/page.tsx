import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { AccessReviewExample } from "@/components/access-review-example";
import { Footer } from "@/components/footer";
import { Navigation } from "@/components/navigation";
import { Button } from "@/components/ui/button";
import { readAccessReview } from "@/lib/access-review";
import { GITHUB_URL, SELF_HOSTING_URL } from "@/lib/config/links";
import { pageTitle } from "@/lib/seo/page-title";
import {
  CONTROL_COUNT,
  CROSSWALK_COUNT,
  FRAMEWORK_COUNT,
  SCF_EDITION,
  formatStat,
} from "@/lib/scf/catalog-stats";

export const metadata: Metadata = {
  title: pageTitle("Control assessments and evidence review"),
};

const catalog = [
  { value: SCF_EDITION, label: "SCF edition" },
  { value: formatStat(CONTROL_COUNT), label: "Controls in catalog" },
  { value: String(FRAMEWORK_COUNT), label: "Supported frameworks" },
  { value: formatStat(CROSSWALK_COUNT), label: "Cross-framework links" },
];

export default function HomePage() {
  const directory = join(process.cwd(), "public/samples/access-review");
  const policy = readFileSync(join(directory, "policy.txt"), "utf8").trim();
  const report = readAccessReview(directory);

  if (report.results.some((row) => !row.review)) throw new Error("Missing example decisions");
  return (
    <div className="min-h-screen bg-white">
      <Navigation />
      <main>
        <section className="ft-container grid items-center gap-8 py-7 sm:py-14 lg:grid-cols-[0.95fr_1.05fr] lg:gap-14 lg:py-20">
          <div>
            <h1 className="text-balance text-[2.3rem] font-bold leading-[1.04] tracking-tight text-ft-black sm:text-6xl xl:text-[4.35rem]">
              Prove your policies meet the frameworks that matter.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed sm:text-lg text-slate-700">
              Graphletter is an open-source tool for checking evidence against the Secure Controls
              Framework (SCF). Follow a payroll review from the written rule to the permissions that
              changed.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <Button asChild size="lg" data-testid="hero-primary-cta">
                <a href="#run-locally">Run the access review locally</a>
              </Button>
              <Link className="text-sm font-medium underline underline-offset-4" href="/try">
                Try a live AI assessment
              </Link>
            </div>
          </div>
          <AccessReviewExample policy={policy} report={report} />
        </section>

        <section id="run-locally" className="scroll-mt-24 border-y border-slate-200 bg-slate-50">
          <div className="ft-container grid gap-7 py-12 lg:grid-cols-[0.95fr_1.05fr] lg:gap-14 lg:py-16">
            <div>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Check your own access records
              </h2>
              <p className="mt-4 max-w-xl leading-relaxed text-slate-700">
                Compare a list of permissions with the reviewer’s decisions and a fresh export. The
                local check reads CSV files on your computer. It needs no account, database or AI
                key.
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-sm text-slate-700">
                With Node.js 24 and pnpm installed, run the sample first.
              </p>
              <pre className="ft-mono mt-3 whitespace-pre-wrap break-all rounded-md border border-slate-200 bg-white p-4 text-sm leading-6">
                <code>{`git clone ${GITHUB_URL}.git
cd graphletter
pnpm install --frozen-lockfile
pnpm review:access`}</code>
              </pre>
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium underline-offset-4">
                <a className="underline" href={GITHUB_URL + "/blob/main/docs/ACCESS-REVIEW.md"}>
                  Use your own files
                </a>
                <a className="underline" href={GITHUB_URL + "/blob/main/lib/access-review.ts"}>
                  Inspect the check on GitHub
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className="ft-container py-12 lg:py-16" data-testid="landing-closing-cta">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Review a document with AI
          </h2>
          <p className="mt-4 max-w-2xl leading-relaxed text-slate-700">
            Choose a sample to see how Graphletter checks a single control. Read the cited passages
            and decide whether they support the finding. A policy alone cannot establish that a
            control operated.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-5">
            <Button asChild size="lg">
              <Link href="/try">Try it with a sample</Link>
            </Button>
            <a
              href={GITHUB_URL + "/blob/main/docs/EVAL.md"}
              className="text-sm font-medium underline underline-offset-4"
            >
              See what we’ve measured
            </a>
            <a href={SELF_HOSTING_URL} className="text-sm font-medium underline underline-offset-4">
              Host your own workspace
            </a>
          </div>
          <dl
            data-testid="hero-stats"
            className="mt-12 grid grid-cols-2 gap-y-6 border-t border-slate-200 pt-7 sm:grid-cols-4 sm:divide-x sm:divide-slate-200"
          >
            {catalog.map(({ value, label }) => (
              <div key={label} className="pr-3 sm:px-5 sm:first:pl-0">
                <dt className="text-sm text-slate-600">{label}</dt>
                <dd className="ft-mono mt-1 text-2xl font-bold tracking-tight">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-sm leading-relaxed text-slate-600">
            These figures describe the{" "}
            <Link href="/frameworks" className="underline underline-offset-4">
              catalog
            </Link>
            . The SCF supplies the mappings. Graphletter checks each new edition before adopting it.{" "}
            <a href={GITHUB_URL + "/blob/main/SEEDING.md"} className="underline underline-offset-4">
              How updates work
            </a>
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
