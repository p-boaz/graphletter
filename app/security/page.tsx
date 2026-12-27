import type { Metadata } from "next";
import { EvidenceHandling } from "@/components/evidence-handling";
import { Footer } from "@/components/footer";
import { Navigation } from "@/components/navigation";
import { FORMER_ACCOUNTS_URL, workspaceEnabled } from "@/lib/config/deployment";
import Link from "next/link";
import { pageTitle } from "@/lib/seo/page-title";

export const metadata: Metadata = { title: pageTitle("Security") };

export default function SecurityPage() {
  const practices = [
    {
      title: "Access to self-hosted uploads",
      description:
        "Self-hosted operators configure Supabase authentication, database permissions and storage policies for their own workspaces.",
    },
    {
      title: "Vulnerability Disclosure",
      description:
        "Please send security reports privately. We aim to acknowledge each report within 48 hours.",
    },
  ];

  return (
    <div className="min-h-screen bg-white">
      <Navigation />

      <section className="bg-gradient-to-br from-ft-cream to-white">
        <div className="ft-container py-20">
          <div className="max-w-3xl space-y-4">
            <h1 className="ft-headline text-4xl lg:text-5xl">Security</h1>
            <p className="ft-sans text-lg text-slate-600 leading-relaxed">
              How Graphletter handles data protection and access control.
            </p>
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="ft-container">
          <div className="max-w-3xl space-y-8">
            <EvidenceHandling />
            {!workspaceEnabled() && (
              <Link href={FORMER_ACCOUNTS_URL} className="block underline underline-offset-4">
                Request access to or deletion of data from a former account
              </Link>
            )}
            {practices.map((p) => (
              <div key={p.title} className="space-y-2 pb-8 border-b border-slate-100 last:border-0">
                <h2 className="ft-serif font-bold text-lg text-ft-black">{p.title}</h2>
                <p className="ft-sans text-slate-600 leading-relaxed">{p.description}</p>
                {p.title === "Vulnerability Disclosure" && (
                  <p className="ft-sans text-slate-600">
                    <a
                      href="mailto:security@graphletter.com?subject=Security%20Disclosure"
                      className="ft-sans text-ft-pink underline underline-offset-4 hover:text-ft-black transition-colors"
                    >
                      security@graphletter.com
                    </a>
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
