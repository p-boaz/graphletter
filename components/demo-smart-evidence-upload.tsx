"use client";

import { AlertCircle, ChevronDown, ChevronUp, FileText, Loader2, Target } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EvidenceSpecimen } from "@/components/objective-assessment-list";
import type { SourceReview } from "@/lib/demo/source-review";
import { AssessmentResultsDisplay } from "@/components/assessment-results-display";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { summarizeObjectives } from "@/lib/assessments/summary";
import { authUrl } from "@/lib/auth/auth-tabs";
import { workspaceEnabled } from "@/lib/config/deployment";
import { SELF_HOSTING_URL } from "@/lib/config/links";
import type { AssessmentResult } from "@/lib/client/smart-evidence-workflow";
import { DEMO_SAMPLES, DEMO_TIMEOUT_MS, type DemoSample } from "@/lib/demo/demo-registry";

function verdictBadgeClass(r: string): string {
  switch (r) {
    case "pass":
      return "border-green-300 bg-green-100 text-green-800";
    case "partial":
      return "border-yellow-300 bg-yellow-100 text-yellow-800";
    case "fail":
      return "border-red-300 bg-red-100 text-red-800";
    default:
      return "border-gray-300 bg-gray-100 text-gray-700";
  }
}

type DemoStep = "select" | "running" | "results" | "review" | "error";

interface DemoAssessmentResponse {
  success: boolean;
  sample: {
    id: string;
    label: string;
    scfControlId: string;
  };
  assessment: AssessmentResult;
}

export function DemoSmartEvidenceUpload() {
  const [selectedSampleId, setSelectedSampleId] = useState<string>("");
  const [step, setStep] = useState<DemoStep>("select");
  const activeRequest = useRef<AbortController | null>(null);
  const [result, setResult] = useState<DemoAssessmentResponse | null>(null);
  const [review, setReview] = useState<SourceReview>([]);
  const [errorMsg, setErrorMsg] = useState("");
  const [quota, setQuota] = useState<{ remaining: number; max: number } | null>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  useEffect(() => {
    if (step !== "select") return;
    const controller = new AbortController();
    fetch("/api/try-it-out/demo/quota", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.remaining === "number" && typeof data.max === "number") {
          setQuota(data);
        }
      })
      .catch(() => {}); // The server enforces quota even if this hint is unavailable.
    return () => controller.abort();
  }, [step]);

  const selectedSample = DEMO_SAMPLES.find((s) => s.id === selectedSampleId);

  async function runDemo() {
    if (!selectedSample || activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setStep("running");
    // Allow the server time to deliver its own deadline response.
    const timer = setTimeout(() => controller.abort(), DEMO_TIMEOUT_MS + 5000);
    try {
      const response = await fetch("/api/try-it-out/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleId: selectedSample.id }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null);
      if (activeRequest.current !== controller) return;
      if (
        response.ok &&
        data?.success === false &&
        Array.isArray(data.review) &&
        data.review.length
      ) {
        setReview(data.review);
        setStep("review");
        return;
      }
      if (
        !response.ok ||
        !data?.success ||
        !data.assessment?.objective_results?.length ||
        !data.sample
      ) {
        throw new Error(data?.error || "The live assessment returned no usable result.");
      }
      setResult(data);
      setStep("results");
    } catch (error) {
      if (activeRequest.current !== controller) return;
      setErrorMsg(
        controller.signal.aborted
          ? "The live assessment timed out. No result is available."
          : error instanceof Error
            ? error.message
            : "No assessment result is available."
      );
      setStep("error");
    } finally {
      clearTimeout(timer);
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  }

  function reset() {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setStep("select");
    setSelectedSampleId("");
    setQuota(null);
    setResult(null);
    setReview([]);
    setErrorMsg("");
  }

  if (step === "select") {
    return (
      <div className="space-y-5">
        <div>
          <Label htmlFor="demo-sample">Select a sample document</Label>
          <Select value={selectedSampleId} onValueChange={setSelectedSampleId}>
            <SelectTrigger
              id="demo-sample"
              data-testid="demo-sample-select"
              className="mt-2 w-full"
            >
              <SelectValue placeholder="Choose a document" />
            </SelectTrigger>
            <SelectContent>
              {DEMO_SAMPLES.map((sample) => (
                <SelectItem key={sample.id} value={sample.id}>
                  {sample.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selectedSample && <SamplePreview key={selectedSample.id} sample={selectedSample} />}
        <div className="flex flex-wrap items-center gap-4">
          <Button
            onClick={runDemo}
            disabled={!selectedSample || quota?.remaining === 0}
            data-testid="demo-run-button"
          >
            Run live assessment
          </Button>
          {quota && (
            <p className="text-sm text-slate-600" data-testid="demo-runs-remaining">
              {quota.remaining} of {quota.max} runs remaining this hour
            </p>
          )}
        </div>
        <p className="text-sm leading-relaxed text-slate-600">
          Each sample uses one preset control. The model can take over a minute to respond. Check
          the source before relying on any finding.
        </p>
      </div>
    );
  }

  if (step === "running") {
    return (
      <div className="space-y-4">
        <div role="status" className="flex items-center gap-3" data-testid="demo-waiting">
          <Loader2 aria-hidden className="size-5 shrink-0 motion-safe:animate-spin" />
          <p>
            Checking {selectedSample?.label} against {selectedSample?.scfControlId}…
          </p>
        </div>
        <p className="text-sm text-slate-600">
          Waiting for the model. Stopping here may still count as a run.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="outline" onClick={reset}>
            Stop waiting
          </Button>
          <Link className="text-sm underline underline-offset-4" href="/#access-review">
            See the instant access review
          </Link>
        </div>
        {selectedSample && <SamplePreview sample={selectedSample} />}
      </div>
    );
  }

  if (step === "review" && selectedSample) {
    return (
      <section data-testid="demo-source-review" className="space-y-5">
        <h2 className="ft-serif text-2xl font-bold">
          Review needed · {selectedSample.scfControlId}
        </h2>
        <p role="status" className="max-w-2xl leading-relaxed">
          Graphletter withheld the verdict because the assessment did not pass its checks. Compare
          the objectives with the document. A missing quote does not mean the evidence is absent.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <a
            href={"/samples/" + selectedSample.sampleFileName}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium underline underline-offset-4"
          >
            Compare with the full source document
          </a>
          <Button variant="outline" onClick={reset}>
            Try another document
          </Button>
        </div>
        {review.map((row) => (
          <article key={row.id} className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="font-semibold">
              {row.id}
              {row.reason && <span className="ml-2 text-sm text-amber-900">{row.reason}</span>}
            </h3>
            <p>{row.question}</p>
            {row.excerpts.map((text, i) => (
              <EvidenceSpecimen key={i} quote={{ text }} />
            ))}
          </article>
        ))}
      </section>
    );
  }

  if (step === "results" && result) {
    const assessment = result.assessment;
    const headline = summarizeObjectives(assessment.objective_results ?? []);
    return (
      <div className="space-y-6">
        <h2 className="ft-serif text-2xl font-bold">Sample findings · {result.sample.label}</h2>
        <div
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          data-testid="demo-results-headline"
        >
          <div className="mb-1 flex items-center gap-2 text-slate-500 text-xs">
            <Target className="h-3.5 w-3.5" />
            <span className="font-mono">{assessment.scf_control_id}</span>
            <span>—</span>
            <span>{assessment.control_title}</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <span className="text-3xl font-bold text-ft-black">
              {headline.total > 0 ? `${headline.passed} of ${headline.total}` : "—"}
            </span>
            <span className="text-slate-600 text-sm">applicable objectives passed</span>
            {headline.passRatePercent !== null && (
              <span className="text-slate-500 text-sm">({headline.passRatePercent}%)</span>
            )}
            <Badge variant="outline" className={verdictBadgeClass(headline.overall)}>
              {headline.overall.toUpperCase().replace("_", " ")}
            </Badge>
          </div>
          <p className="mt-2 text-slate-500 text-xs" data-testid="demo-results-confidence">
            The model reported {Math.round(headline.confidence * 100)}% average confidence.{" "}
            <span className="text-slate-400">
              A reviewer must check the cited text and the interpretation.
            </span>
          </p>
        </div>

        {selectedSample && (
          <a
            href={"/samples/" + selectedSample.sampleFileName}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block text-sm font-medium underline underline-offset-4"
          >
            Compare with the full source document
          </a>
        )}
        {assessment.objective_results && assessment.objective_results.length > 0 && (
          <AssessmentResultsDisplay
            hideSummary
            assessments={[
              {
                id: assessment.id,
                scf_control_id: assessment.scf_control_id,
                overall_result: assessment.overall_result,
                overall_confidence: assessment.overall_confidence,
                summary: assessment.summary,
                control_title: assessment.control_title,
                control_description: assessment.control_description,
                control_guidance: assessment.control_guidance,
                domain_name: assessment.domain_name,
                ai_generated: true,
                objective_results: assessment.objective_results,
                maturity_assessment: assessment.maturity_assessment,
                maturity_levels: assessment.maturity_levels,
              },
            ]}
          />
        )}

        <div className="flex flex-wrap items-center gap-4">
          <Button variant="outline" onClick={reset}>
            Try another document
          </Button>
          {workspaceEnabled() ? (
            <Link className="text-sm underline underline-offset-4" href={authUrl("signup")}>
              Create an account to review your own files
            </Link>
          ) : (
            <a className="text-sm underline underline-offset-4" href={SELF_HOSTING_URL}>
              Run Graphletter on your own infrastructure
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div role="alert" className="flex items-center gap-3 text-red-800">
        <AlertCircle className="size-5 shrink-0" aria-hidden />
        <p>{errorMsg}</p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="outline" onClick={reset}>
          Choose a sample
        </Button>
        <Link href="/#access-review" className="text-sm underline underline-offset-4">
          See the instant access review
        </Link>
      </div>
    </div>
  );
}

function SamplePreview({ sample }: { sample: DemoSample }) {
  const [expanded, setExpanded] = useState(false);
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  async function toggle() {
    const next = !expanded;
    setExpanded(next);
    if (next && content === null && !loading) {
      setLoading(true);
      setFetchError(null);
      try {
        const res = await fetch(`/samples/${sample.sampleFileName}`);
        if (!res.ok) throw new Error(`Failed to load (${res.status})`);
        const text = await res.text();
        setContent(text);
      } catch (err) {
        setFetchError(err instanceof Error ? err.message : "Could not load document");
      } finally {
        setLoading(false);
      }
    }
  }

  const lineCount = content?.split("\n").length ?? null;
  const wordCount = content ? content.trim().split(/\s+/).length : null;

  return (
    <Card className="border-slate-200 bg-ft-cream/40">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
          <FileText className="h-4 w-4 text-ft-pink" />
          {sample.label}
          <Badge variant="outline" className="ml-auto text-[10px]">
            {sample.evidenceType}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-slate-600 text-xs leading-relaxed">{sample.documentDescription}</p>
        <div className="rounded-md bg-white/80 p-2.5">
          <p className="mb-1 font-medium text-slate-500 text-[10px] uppercase tracking-wide">
            Compliance question being tested
          </p>
          <p className="text-slate-700 text-xs leading-relaxed">{sample.controlSummary}</p>
          <Badge variant="outline" className="mt-1.5 text-[10px]">
            {sample.scfControlId}
          </Badge>
        </div>

        <div className="rounded-md border border-slate-200 bg-white/80">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={expanded}
            data-testid="demo-sample-expand"
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-slate-700 text-xs transition-colors hover:bg-ft-cream/60"
          >
            <span className="flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-ft-pink" />
              <span className="font-medium">
                {expanded ? "Hide full document" : "View full document"}
              </span>
              <span className="hidden text-[10px] text-slate-500 sm:inline">
                {sample.sampleFileName}
              </span>
            </span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
            )}
          </button>
          {expanded && (
            <div className="border-slate-200 border-t">
              {loading && (
                <div className="flex items-center gap-2 px-3 py-4 text-slate-600 text-xs">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading document…
                </div>
              )}
              {fetchError && <div className="px-3 py-3 text-red-700 text-xs">{fetchError}</div>}
              {content && !loading && !fetchError && (
                <>
                  <div className="flex items-center justify-between gap-2 border-slate-200 border-b bg-slate-50 px-3 py-1.5 text-[10px] text-slate-600">
                    <span>This is the exact text the AI reads during assessment.</span>
                    {lineCount !== null && wordCount !== null && (
                      <span className="font-medium">
                        {lineCount} lines · {wordCount} words
                      </span>
                    )}
                  </div>
                  <pre
                    data-testid="demo-sample-content"
                    className="max-h-80 overflow-auto whitespace-pre-wrap break-words px-3 py-3 font-mono text-[11px] leading-relaxed text-slate-800"
                  >
                    {content}
                  </pre>
                </>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
