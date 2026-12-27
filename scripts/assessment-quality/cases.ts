import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "csv-parse/sync";
import provenance from "../../data/PROVENANCE.json";
import sources from "../../fixtures/assessment-quality/sources.json";
import type { AssessmentObjective, MaturityLevels } from "../../lib/ai/assess-evidence/types";
import { SCF_EDITION } from "../../lib/scf/catalog-stats";

export const directory = "scripts/out/assessment-quality";
export const payrollSource = "Synthetic payroll review";
export const digest = (text: string) => createHash("sha256").update(text).digest("hex");

export interface Pair {
  id: string;
  source: string;
  content: string;
  control: { id: string; title: string; description: string; target_maturity_level: null };
  objectives: AssessmentObjective[];
  maturity: MaturityLevels;
}

export function verifySource(content: string, expected: string, name: string) {
  if (digest(content) !== expected) throw new Error(`Source changed: ${name}. Review before use.`);
}

// The historical probe owns its five immutable source URLs. Only reuse the
// document identifiers, not the probe's control choices or model outputs.
function documents() {
  const probe: { slug: string; raw_url: string }[] = parse(
    readFileSync("fixtures/assessment-probe-manifest.csv"),
    { columns: true }
  );
  return sources.map((source) => {
    const url = source.url ?? probe.find(({ slug }) => source.slug === slug)?.raw_url;
    if (
      !url ||
      !/^https:\/\/gitlab\.com\/gitlab-com\/content-sites\/handbook\/-\/raw\/[0-9a-f]{40}\//.test(
        url
      )
    ) {
      throw new Error("Expected a pinned GitLab handbook source for " + source.slug);
    }
    return { ...source, url, path: join(directory, "sources", source.sha256 + ".md") };
  });
}

export async function prepareSources() {
  mkdirSync(join(directory, "sources"), { recursive: true });
  for (const doc of documents()) {
    if (existsSync(doc.path)) continue;
    const response = await fetch(doc.url, {
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`${doc.slug} returned HTTP ${response.status}`);
    const text = await response.text();
    verifySource(text, doc.sha256, doc.slug);
    writeFileSync(doc.path, text, { flag: "wx" });
  }
}

function table(csv: string, key: number, header: string) {
  const spec = [...provenance.sheets, ...provenance.derived].find((s) => s.csv === csv);
  if (!spec || provenance.scfVersion !== SCF_EDITION) throw new Error("Check SCF provenance");
  const text = readFileSync(csv, "utf8");
  verifySource(text, spec.sha256, csv);
  const [headers, ...rows]: string[][] = parse(text, { bom: true, skip_empty_lines: true });
  if (headers[key] !== header) throw new Error(`Review ${csv} columns`);
  return rows.map((row) => row.map((field) => field.trim()));
}

export function loadPairs(): Pair[] {
  const controls = table("data/controls.csv", 2, "SCF #");
  const criteria = table("data/full_scf_rev.csv", 0, "SCF #");
  const objectives = table("data/Assessment_objectives.csv", 1, "SCF AO #");
  const requests = table("data/evidence-request-list.csv", 1, "ERL #");
  const pairs: Pair[] = [];

  function add(slug: string, source: string, content: string, erl: string, controlId: string) {
    const control = controls.find((row) => row[2] === controlId);
    const levels = criteria.find(([id]) => id === controlId)?.slice(1, 7);
    const links = requests.find((row) => row[1] === erl)?.[5].split(/\s+/);
    const items = objectives
      .filter(([id]) => id === controlId)
      .map(([, id, statement]) => ({
        id,
        scf_ao_id: id,
        assessment_objective: statement,
      }));
    if (
      !control?.[1] ||
      !control[3] ||
      !links?.includes(controlId) ||
      !levels?.some(Boolean) ||
      !items.length ||
      items.some((o) => !o.id || !o.assessment_objective) ||
      new Set(items.map((o) => o.id)).size !== items.length ||
      !content.trim()
    ) {
      throw new Error(`Incomplete or unmapped pair ${slug} / ${erl} / ${controlId}`);
    }
    pairs.push({
      id: slug + "/" + controlId,
      source,
      content,
      control: {
        id: controlId,
        title: control[1],
        description: control[3],
        target_maturity_level: null,
      },
      objectives: items,
      maturity: Object.fromEntries(
        levels.map((text, i) => [`level_${i}_description`, text || null])
      ),
    });
  }

  for (const doc of documents()) {
    if (!existsSync(doc.path)) throw new Error("Run pnpm eval:assessment prepare first");
    const content = readFileSync(doc.path, "utf8");
    verifySource(content, doc.sha256, doc.slug);
    for (const control of doc.controls) add(doc.slug, doc.url, content, doc.erl, control);
  }
  // Change only what a reviewer can see at each stage of the same quarter.
  const files = ["policy.txt", "grants.csv", "decisions.csv", "retest.csv"];
  let packet = "";
  for (const file of files) {
    packet +=
      "## " + file + "\n" + readFileSync(join("public/samples/access-review", file), "utf8") + "\n";
    add("payroll-" + file.split(".")[0], payrollSource, packet, "E-IAM-01", "IAC-17");
  }
  if (new Set(pairs.map((p) => p.id)).size !== pairs.length) throw new Error("Duplicate case");
  return pairs;
}

export function fingerprint(pairs: Pair[]) {
  return digest(JSON.stringify({ edition: SCF_EDITION, pairs }));
}
