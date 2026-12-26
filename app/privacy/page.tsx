import { EvidenceHandling } from "@/components/evidence-handling";
import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Navigation } from "@/components/navigation";
import { GITHUB_URL } from "@/lib/config/links";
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
        <section className="prose prose-slate mt-8 max-w-3xl">
          <EvidenceHandling />
          <h2>What we collect</h2>
          <ul>
            <li>Account details such as name, email address and organization.</li>
            <li>Evidence documents you upload and the AI assessments generated from them.</li>
            <li>Operational telemetry needed to secure the service and investigate failures.</li>
          </ul>
          <h2>What we don&apos;t do</h2>
          <ul>
            <li>We do not train models on your documents.</li>
            <li>We do not sell your data.</li>
          </ul>
          <p>
            For general questions, open an issue on{" "}
            <a href={`${GITHUB_URL}/issues`} target="_blank" rel="noopener noreferrer">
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
