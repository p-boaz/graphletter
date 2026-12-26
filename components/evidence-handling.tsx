export function EvidenceHandling() {
  return (
    <section data-testid="evidence-handling" className="space-y-3 text-slate-700 leading-relaxed">
      <h2 className="ft-serif font-bold text-lg text-ft-black">Where your evidence goes</h2>
      <p>
        <strong>Local access review.</strong> The <code>pnpm review:access</code> command reads
        files on your computer. It sends no records to Graphletter or an AI provider.
      </p>
      <p>
        <strong>Public demo.</strong> The live demo sends a sample supplied by Graphletter to an AI
        provider. You can also read the payroll example without starting an assessment.
      </p>
      <p>
        <strong>Signed-in uploads.</strong> Graphletter stores uploaded files, extracted text and
        assessment results in Supabase. Files remain in storage after assessment so you can review
        them later.
      </p>
      <p>
        <strong>AI processing.</strong> The configured provider can receive extracted text or the
        image itself. Graphletter can request a 24-hour prompt cache from OpenAI. Provider retention
        depends on the service and account settings. Only upload information you have permission to
        share.
      </p>
    </section>
  );
}
