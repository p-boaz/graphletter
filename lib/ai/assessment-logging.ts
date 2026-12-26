import { randomUUID } from "crypto";
import { appendFile, mkdir, readFile } from "fs/promises";
import { join } from "path";
import { createLogger } from "@/lib/logger";

const log = createLogger("lib/ai/assessment-logging");

export type AIAssessmentLogScope = "ai_call" | "control_assessment" | "retry" | "timeout";
export type AIAssessmentLogStatus = "success" | "error" | "warning";

export interface AIAssessmentLogEntry {
  id: string;
  timestamp: string;
  requestId?: string;
  sessionId?: string | null;
  scope: AIAssessmentLogScope;
  status: AIAssessmentLogStatus;
  evidenceId?: string;
  evidenceContentHash?: string;
  scfControlId?: string;
  objectiveIds?: string[];
  modelProvider?: string;
  modelName?: string;
  latencyMs?: number;
  prompt?: Record<string, unknown>;
  response?: Record<string, unknown>;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface ReadAIAssessmentLogsOptions {
  limit?: number;
  requestId?: string;
  scfControlId?: string;
  evidenceContentHash?: string;
  scope?: AIAssessmentLogScope;
}

const LOG_DIR = join(process.cwd(), ".logs", "ai-assessment");
const LOG_FILE = join(LOG_DIR, "assessment-logs.jsonl");

// Never send prompts, model output, evidence details or raw provider errors
// to deployment logs. Local probe reports only need call metadata and usage.
function diagnostics(entry: AIAssessmentLogEntry): AIAssessmentLogEntry {
  const {
    id,
    timestamp,
    requestId,
    scope,
    status,
    scfControlId,
    modelProvider,
    modelName,
    latencyMs,
    metadata,
  } = entry;
  return {
    id,
    timestamp,
    requestId,
    scope,
    status,
    scfControlId,
    modelProvider,
    modelName,
    latencyMs,
    metadata: {
      call: metadata?.call,
      attempt: metadata?.attempt,
      assessment_contract_version: metadata?.assessment_contract_version,
      objectiveCount: metadata?.objectiveCount,
    },
    response: { usage: entry.response?.usage },
  };
}

export async function appendAIAssessmentLog(
  entry: Omit<AIAssessmentLogEntry, "id" | "timestamp">
): Promise<AIAssessmentLogEntry> {
  const fullEntry: AIAssessmentLogEntry = {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    ...entry,
  };

  const event = diagnostics(fullEntry);
  if (process.env.NODE_ENV === "production") {
    log[entry.status === "error" ? "error" : entry.status === "warning" ? "warn" : "info"](
      "assessment.recorded",
      { ...event }
    );
    return event;
  }
  try {
    await mkdir(LOG_DIR, { recursive: true });
    await appendFile(
      LOG_FILE,
      `${JSON.stringify({ ...event, evidenceContentHash: entry.evidenceContentHash })}\n`,
      "utf8"
    );
  } catch (error) {
    log.error("assessment_logging.append_failed", {
      detail: error instanceof Error ? error.message : String(error),
    });
  }

  return event;
}

export async function readAIAssessmentLogs(
  options: ReadAIAssessmentLogsOptions = {}
): Promise<AIAssessmentLogEntry[]> {
  if (process.env.NODE_ENV === "production") return [];
  const { limit = 100, requestId, scfControlId, evidenceContentHash, scope } = options;

  try {
    const raw = await readFile(LOG_FILE, "utf8");
    const parsed = raw
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .map((line) => {
        try {
          return JSON.parse(line) as AIAssessmentLogEntry;
        } catch {
          return null;
        }
      })
      .filter((entry): entry is AIAssessmentLogEntry => entry !== null);

    const filtered = parsed.filter((entry) => {
      if (requestId && entry.requestId !== requestId) return false;
      if (scfControlId && entry.scfControlId !== scfControlId) return false;
      if (evidenceContentHash && entry.evidenceContentHash !== evidenceContentHash) return false;
      if (scope && entry.scope !== scope) return false;
      return true;
    });

    return filtered
      .reverse()
      .slice(0, Math.max(1, Math.min(limit, 1000)))
      .map(diagnostics);
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === "ENOENT") {
      return [];
    }
    log.error("assessment_logging.read_failed", {
      detail: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}
