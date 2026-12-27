import { EvidenceHandling } from "@/components/evidence-handling";
import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Navigation } from "@/components/navigation";
import { workspaceEnabled } from "@/lib/config/deployment";
import { GITHUB_URL, SELF_HOSTING_URL } from "@/lib/config/links";
import Link from "next/link";
import { pageTitle } from "@/lib/seo/page-title";

export const metadata: Metadata = { title: pageTitle("Privacy Policy") };

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navigation />
      <main className="ft-container flex-1 py-16">
        <div className="flex items-center gap-3">
          <h1 className="ft-serif text-4xl font-bold">Privacy Policy</h1>
          <span
            className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-800"
            data-testid="legal-draft-badge"
          >
            Draft
          </span>
        </div>
        <p className="mt-4 text-slate-600">
          Updated December 26, 2026. This draft awaits legal review.
        </p>
        {!workspaceEnabled() && (
          <section
            id="former-accounts"
            aria-labelledby="former-heading"
            className="ft-paper mt-8 max-w-3xl scroll-mt-24 space-y-4 rounded-sm border border-slate-200 p-5 leading-relaxed sm:p-7"
          >
            <h2 id="former-heading" className="ft-serif text-2xl font-bold">
              Hosted accounts have closed
            </h2>
            <p>
              Graphletter.com stopped accepting registrations, sign-ins and uploads on December 26,
              2026. Closing the workspace did not erase existing account records or stored files.
            </p>
            <p>
              For access or deletion requests, email{" "}
              <a
                className="break-all underline underline-offset-4"
                href="mailto:security@graphletter.com?subject=Former%20account"
              >
                security@graphletter.com
              </a>{" "}
              from your former account address. Leave out documents and passwords. Keep requests out
              of public GitHub issues.
            </p>
            <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold underline underline-offset-4">
              <Link href="/#run-locally">Check access records locally</Link>
              <a href={SELF_HOSTING_URL}>Host your own workspace</a>
            </div>
          </section>
        )}
        <section className="mt-8 max-w-3xl space-y-3 text-slate-700 leading-relaxed">
          <EvidenceHandling />
          <h2 className="ft-serif pt-4 text-lg font-bold text-ft-black">What we collect</h2>
          <ul className="list-disc space-y-1 pl-5">
            {workspaceEnabled() && (
              <>
                <li>Account details such as name, email address and organization.</li>
                <li>Evidence documents you upload and the AI assessments generated from them.</li>
              </>
            )}
            <li>Operational telemetry needed to secure the service and investigate failures.</li>
          </ul>
          <h2 className="ft-serif pt-4 text-lg font-bold text-ft-black">What we don&apos;t do</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>We do not train models on your documents.</li>
            <li>We do not sell your data.</li>
          </ul>
          <p>
            For public product questions, open an issue on{" "}
            <a
              className="underline underline-offset-4"
              href={`${GITHUB_URL}/issues`}
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
            . Keep private information out of public issues.
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
