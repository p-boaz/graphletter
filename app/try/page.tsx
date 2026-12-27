import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/footer";
import { Navigation } from "@/components/navigation";
import { TryItOutContent } from "@/components/try-it-out-content";
import { workspaceEnabled } from "@/lib/config/deployment";
import { SELF_HOSTING_URL } from "@/lib/config/links";
import { pageTitle } from "@/lib/seo/page-title";

export const metadata: Metadata = { title: pageTitle("Try") };

export default function TryPage() {
  return (
    <div className="min-h-screen bg-white">
      <Navigation />

      <section className="bg-gradient-to-br from-ft-cream to-white py-14">
        <div className="ft-container">
          <div className="max-w-4xl space-y-4">
            <h1
              className="ft-headline text-4xl text-ft-black lg:text-5xl"
              data-testid="try-it-out-heading"
            >
              Review a document with AI
            </h1>
            <p
              className="ft-sans text-lg text-slate-700 leading-relaxed"
              data-testid="try-it-out-summary"
            >
              Inspect the control, read the evidence and decide what the document supports.{" "}
              {workspaceEnabled() ? (
                "Use your workspace to review your own files."
              ) : (
                <>
                  This demo uses sample documents only. To assess your own files,{" "}
                  <a className="underline underline-offset-4" href={SELF_HOSTING_URL}>
                    host Graphletter yourself
                  </a>
                  .
                </>
              )}
            </p>
            <Link
              href="/#access-review"
              className="inline-block text-sm font-medium underline underline-offset-4"
            >
              View the payroll example without running AI
            </Link>
          </div>
        </div>
      </section>

      <section className="py-10" data-testid="try-it-out-live-upload-section">
        <div className="ft-container space-y-6 max-w-4xl">
          <TryItOutContent />
        </div>
      </section>

      <Footer />
    </div>
  );
}
