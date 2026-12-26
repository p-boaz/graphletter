import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createHash, randomUUID } from "crypto";
import { readFile } from "fs/promises";
import { type NextRequest, NextResponse } from "next/server";
import { join } from "path";
import { assessmentTruncationKillSwitchEnabled } from "@/lib/ai/assess-evidence/contract";
import { evaluateControl } from "@/lib/ai/assess-evidence/evaluate-control";
import { sourceReview } from "@/lib/demo/source-review";
import { consumeDemoQuota } from "@/lib/demo/demo-quota";
import { DEMO_TIMEOUT_MS, getDemoSampleById } from "@/lib/demo/demo-registry";
import { apiError } from "@/lib/api/error-response";
import { createLogger } from "@/lib/logger";
import { getClientIpAddress } from "@/lib/security/rate-limit";
import { getSupabaseServerUrl, getSupabaseServiceRoleKey } from "@/lib/supabase/env";

const log = createLogger("api/try-it-out/demo");

export async function POST(request: NextRequest) {
  const deadline = AbortSignal.timeout(DEMO_TIMEOUT_MS);
  const abortSignal = AbortSignal.any([deadline, request.signal]);
  try {
    const body = await request.json().catch(() => null);
    const sample = getDemoSampleById(body?.sampleId);
    if (!sample) return NextResponse.json({ error: "Unknown demo sample" }, { status: 400 });
    if (assessmentTruncationKillSwitchEnabled()) {
      return apiError("demo.checks_disabled", "Source verification is unavailable.", 503);
    }

    const quota = await consumeDemoQuota(getClientIpAddress(request.headers) ?? "unknown");
    if (!quota.ok) {
      return NextResponse.json(
        {
          error: "No sample runs remaining. Try again later.",
          retryAfterSeconds: quota.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(quota.retryAfterSeconds),
            "X-RateLimit-Limit": String(quota.max),
            "X-RateLimit-Remaining": String(quota.remaining),
          },
        }
      );
    }
    const sampleId = sample.id;

    log.info("Demo assessment started", {
      sampleId,
      controlId: sample.scfControlId,
    });

    // Read sample file from disk
    const samplePath = join(process.cwd(), "public", "samples", sample.sampleFileName);
    const fileContent = await readFile(samplePath, "utf-8");

    // Query SCF data (read-only) via service client
    const serviceSupabase = createServiceClient(
      getSupabaseServerUrl(),
      getSupabaseServiceRoleKey(),
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const [controlResult, maturityResult, objectivesResult] = await Promise.all([
      serviceSupabase
        .from("scf_controls")
        .select(
          `id, title, description, guidance_micro, guidance_small, guidance_medium,
					target_maturity_level, domain_id, scf_domains!domain_id (id, name)`
        )
        .eq("id", sample.scfControlId)
        .abortSignal(abortSignal)
        .single(),
      serviceSupabase
        .from("scf_maturity_levels")
        .select(
          "level_0_description, level_1_description, level_2_description, level_3_description, level_4_description, level_5_description"
        )
        .eq("scf_control_id", sample.scfControlId)
        .limit(1)
        .abortSignal(abortSignal),
      serviceSupabase
        .from("scf_assessment_objectives")
        .select("id, scf_ao_id, assessment_objective, assessment_procedure, expected_results")
        .eq("scf_control_id", sample.scfControlId)
        .abortSignal(abortSignal),
    ]);

    abortSignal.throwIfAborted();
    if (
      controlResult.error ||
      !controlResult.data ||
      maturityResult.error ||
      objectivesResult.error ||
      !objectivesResult.data?.length
    ) {
      return apiError("demo.catalog_unavailable", "Sample control data unavailable.", 503);
    }
    const control = controlResult.data;
    const maturity = maturityResult.data?.[0] ?? null;
    const id = "demo-" + randomUUID();
    const { quality, objectiveResults, enhancedObjectiveResults, maturityAssessment, summary } =
      await evaluateControl(fileContent, null, control, objectivesResult.data, maturity, {
        requestId: id,
        sessionId: null,
        evidenceId: id,
        scfControlId: control.id,
        evidenceContentHash: createHash("sha256").update(fileContent).digest("hex"),
        abortSignal,
      });
    if (!quality.isValid || enhancedObjectiveResults.length !== objectivesResult.data.length) {
      log.warn("demo.verdict_withheld", {
        sampleId,
        controlId: control.id,
        detail: quality.reason,
      });
      return NextResponse.json(
        {
          success: false,
          review: sourceReview(fileContent, objectivesResult.data, objectiveResults),
        },
        { headers: { "X-RateLimit-Remaining": String(quota.remaining) } }
      );
    }
    log.info("Demo assessment completed", {
      sampleId,
      controlId: control.id,
      result: summary.overall,
    });
    return NextResponse.json(
      {
        success: true,
        sample: { id: sampleId, label: sample.label, scfControlId: control.id },
        assessment: {
          id,
          scf_control_id: control.id,
          control_title: control.title,
          control_description: control.description,
          control_guidance:
            control.guidance_micro || control.guidance_small || control.guidance_medium,
          domain_name: Array.isArray(control.scf_domains)
            ? control.scf_domains[0]?.name
            : undefined,
          overall_result: summary.overall,
          overall_confidence: summary.confidence,
          summary: summary.total
            ? `${summary.passed} of ${summary.total} applicable objectives passed.`
            : "No applicable objectives.",
          objective_results: enhancedObjectiveResults,
          maturity_assessment: maturityAssessment,
          maturity_levels: maturity,
        },
      },
      { headers: { "X-RateLimit-Remaining": String(quota.remaining) } }
    );
  } catch (error) {
    if (deadline.aborted) {
      return NextResponse.json(
        { error: "The live assessment timed out. No result is available." },
        { status: 504 }
      );
    }
    return apiError("demo.assessment_failed", "Demo assessment failed", 500, error);
  }
}
