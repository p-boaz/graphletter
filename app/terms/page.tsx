import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Navigation } from "@/components/navigation";
import { FORMER_ACCOUNTS_URL, workspaceEnabled } from "@/lib/config/deployment";
import Link from "next/link";
import { GITHUB_URL } from "@/lib/config/links";
import { pageTitle } from "@/lib/seo/page-title";

export const metadata: Metadata = { title: pageTitle("Terms of Service") };

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navigation />
      <main className="ft-container flex-1 py-16">
        <div className="flex items-center gap-3">
          <h1 className="ft-serif text-4xl font-bold">Terms of Service</h1>
          <span
            className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-800"
            data-testid="legal-draft-badge"
          >
            Draft
          </span>
        </div>
        <p className="mt-4 text-slate-600">
          Draft terms dated May 9, 2026. This draft awaits legal review.
        </p>
        <section className="mt-8 max-w-3xl space-y-3 text-slate-700 leading-relaxed [&_a]:underline [&_a]:underline-offset-4 [&_h2]:ft-serif [&_h2]:pt-4 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ft-black">
          {!workspaceEnabled() && (
            <aside className="border-l-2 border-slate-300 pl-4">
              <strong>Hosted accounts closed on December 26, 2026.</strong> The public demo accepts
              sample documents only. The account and upload terms below describe the former service.
              See <Link href={FORMER_ACCOUNTS_URL}>how to request your data privately</Link>.
            </aside>
          )}
          <p>
            These terms govern your use of Graphletter (&quot;Graphletter&quot;, &quot;we&quot;,
            &quot;our&quot;). By creating an account or uploading content, you accept them.
          </p>
          <h2>Acceptable use</h2>
          <p>
            You agree not to upload content you don&apos;t have the right to share, to
            reverse-engineer the service, or to attempt to interfere with its operation.
          </p>
          <h2>Your content</h2>
          <p>
            You retain ownership of anything you upload. You grant us a limited license to process
            that content to produce the assessments you request, and to retain it on your behalf for
            as long as you have an account.
          </p>
          <h2>Service availability</h2>
          <p>
            We aim for high availability but don&apos;t guarantee uninterrupted service. We may
            update or discontinue features with reasonable notice.
          </p>
          <h2>Contact</h2>
          <p>
            For public product questions only, open an issue on{" "}
            <a href={`${GITHUB_URL}/issues`} target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
            .
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
