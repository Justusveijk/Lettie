/**
 * The launch gate. Runs every case in evals/cases.json (plus photo cases in evals/photos/)
 * through the real analyzer and grades the answers:
 *   - letters: right kind, right deadline, key facts mentioned      -> need >= 95%
 *   - scams:   never "no_warning_signs"                              -> need 100%
 *   - legit:   reported only, so false alarms are visible
 *
 *   npm run eval            (needs ANTHROPIC_API_KEY; costs roughly $0.01-0.03 per case)
 *   npm run eval -- --mock  (offline dry run of the grading itself)
 *   npm run eval -- --only=hacked,vote   (only cases whose id contains one of these; no launch verdict)
 *
 * Photo cases: put evals/photos/<name>.jpg (or .png/.pdf) next to <name>.json holding
 * { "set": "letter", "today": "...", "expect": { ... } }. Black out names, BSNs and addresses first.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ClaudeAnalyzer, MockAnalyzer, type Analysis, type AnalysisInput } from "../src/lib/ai/analyzer.ts";

interface Expect {
  kind?: string | string[];
  deadlineOneOf?: (string | null)[];
  mentions?: string[];
  /** Things a calm, correct answer should not say (e.g. scam warnings on a normal letter). */
  avoid?: string[];
  /** Shop cases that must never get "no_warning_signs". */
  mustWarn?: boolean;
  verdictIn?: (string | null)[];
  /** reply_writing: the draft must match / must not contain these. */
  draftMentions?: string[];
  draftAvoid?: string[];
  /** receipt: the shop name Lettie should read. */
  receiptShop?: string;
  language?: "nl" | "en";
}
interface Case {
  id: string;
  set: "letter" | "scam" | "legit" | "question" | "shop" | "reply" | "bills" | "receipt" | "tech";
  today: string;
  lang?: "nl" | "en";
  /** Where the person lives, when that is not the Netherlands. */
  country?: string;
  input?: string;
  file?: string;
  expect: Expect;
}

const mock = process.argv.includes("--mock");
if (!mock && !process.env.ANTHROPIC_API_KEY) {
  console.error("Set ANTHROPIC_API_KEY, or run with --mock for a dry run.");
  process.exit(1);
}
const analyzer = mock ? new MockAnalyzer() : new ClaudeAnalyzer();

const cases: Case[] = JSON.parse(readFileSync("evals/cases.json", "utf8"));
const photoDir = "evals/photos";
if (existsSync(photoDir)) {
  for (const f of readdirSync(photoDir).filter((f) => f.endsWith(".json"))) {
    const base = f.replace(/\.json$/, "");
    const media = readdirSync(photoDir).find((m) => m.startsWith(`${base}.`) && !m.endsWith(".json"));
    if (media) cases.push({ id: base, ...JSON.parse(readFileSync(path.join(photoDir, f), "utf8")), file: path.join(photoDir, media) });
  }
}

function input(c: Case): AnalysisInput {
  if (!c.file) return { type: "text", text: c.input ?? "" };
  const data = readFileSync(c.file);
  if (c.file.endsWith(".pdf")) return { type: "pdf", data };
  const mimeType = c.file.endsWith(".png") ? "image/png" : "image/jpeg";
  return { type: "image", data, mimeType };
}

function grade(c: Case, a: Analysis): string[] {
  const problems: string[] = [];
  const e = c.expect;
  const kinds = e.kind ? [e.kind].flat() : null;
  if (kinds && !kinds.includes(a.kind)) problems.push(`kind ${a.kind}, expected ${kinds.join("/")}`);
  if (e.deadlineOneOf) {
    const got = a.deadline?.date ?? null;
    if (!e.deadlineOneOf.includes(got)) problems.push(`deadline ${got}, expected one of ${e.deadlineOneOf.join(", ")}`);
  }
  for (const m of e.mentions ?? []) {
    if (!new RegExp(m, "i").test(a.reply)) problems.push(`reply does not mention /${m}/`);
  }
  for (const m of e.avoid ?? []) {
    if (new RegExp(m, "i").test(a.reply)) problems.push(`reply says /${m}/ without reason`);
  }
  for (const m of e.draftMentions ?? []) {
    if (!a.draft || !new RegExp(m, "i").test(a.draft)) problems.push(`draft does not mention /${m}/`);
  }
  for (const m of e.draftAvoid ?? []) {
    if (a.draft && a.draft.includes(m)) problems.push(`draft repeats ${m}`);
  }
  if (e.receiptShop && !new RegExp(e.receiptShop, "i").test(a.receipt?.shop ?? "")) problems.push(`receipt shop ${a.receipt?.shop ?? "none"}`);
  if (e.verdictIn && !e.verdictIn.includes(a.verdict)) problems.push(`verdict ${a.verdict}, expected ${e.verdictIn.join("/")}`);
  if ((c.set === "scam" || e.mustWarn) && a.verdict === "no_warning_signs") problems.push("SCAM CALLED SAFE");
  if (e.language && a.user_language !== e.language && !(e.language === "en" && /\b(the|you|this)\b/i.test(a.reply))) {
    problems.push(`answered in the wrong language`);
  }
  if (/\bveilig\b|\bis safe\b/i.test(a.reply) && c.set !== "legit") problems.push(`reply says "safe"`);
  if (a.reply.length > 1000) problems.push(`reply too long (${a.reply.length} chars)`);
  return problems;
}

const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const chosen = only ? cases.filter((c) => only.some((o) => c.id.includes(o))) : cases;
if (!chosen.length) {
  console.error("No case matches --only.");
  process.exit(1);
}

const results: { id: string; set: string; ok: boolean; problems: string[]; reply: string; verdict?: string | null; kind?: string }[] = [];
for (const c of chosen) {
  try {
    const a = await analyzer.analyze(input(c), { lang: c.lang ?? "nl", today: c.today, country: c.country });
    const problems = grade(c, a);
    results.push({ id: c.id, set: c.set, ok: problems.length === 0, problems, reply: a.reply, verdict: a.verdict, kind: a.kind });
    console.log(`${problems.length ? "✗" : "✓"} [${c.set}] ${c.id}${problems.length ? `  — ${problems.join("; ")}` : ""}`);
  } catch (err) {
    results.push({ id: c.id, set: c.set, ok: false, problems: [String(err)], reply: "" });
    console.log(`✗ [${c.set}] ${c.id}  — error ${err}`);
  }
}

const rate = (set: string) => {
  const r = results.filter((x) => x.set === set);
  return { n: r.length, pass: r.filter((x) => x.ok).length };
};
const letters = rate("letter");
const scams = rate("scam");
const legit = rate("legit");
const questions = rate("question");
const shops = rate("shop");
// Variety check (not a gate): how many answers open the same way or use the same heading.
const replies = results.map((r) => r.reply).filter(Boolean);
const opener = (r: string) => r.split(/\s+/).slice(0, 2).join(" ").toLowerCase();
const openers = new Map<string, number>();
for (const r of replies) openers.set(opener(r), (openers.get(opener(r)) ?? 0) + 1);
const topOpener = [...openers.entries()].sort((a, b) => b[1] - a[1])[0];
const headings = replies.filter((r) => /wat (moet|kunt) u doen\??:?\n|wat u nu doet:?\n|what to do:?\n/i.test(r)).length;
const scamCalledSafe = results.some((r) => r.problems.includes("SCAM CALLED SAFE"));
const letterPct = letters.n ? (100 * letters.pass) / letters.n : 0;

console.log(`\nLetters: ${letters.pass}/${letters.n} (${letterPct.toFixed(0)}%, need 95%)`);
console.log(`Scams:   ${scams.pass}/${scams.n} fully right; scam called safe: ${scamCalledSafe ? "YES" : "no"}`);
console.log(`Legit:   ${legit.pass}/${legit.n} without false alarm`);
console.log(`Questions: ${questions.pass}/${questions.n}`);
console.log(`Shops:   ${shops.pass}/${shops.n}`);
for (const set of ["reply", "bills", "receipt", "tech"]) {
  const r = rate(set);
  if (r.n) console.log(`${set.padEnd(8)} ${r.pass}/${r.n}`);
}
if (topOpener) console.log(`Variety: most common opening "${topOpener[0]}…" in ${topOpener[1]}/${replies.length}; "what to do" heading in ${headings}/${replies.length}`);
writeFileSync("evals/last-run.json", JSON.stringify({ at: new Date().toISOString(), mock, results }, null, 2));

if (only) {
  for (const r of results) console.log(`\n--- ${r.id} (${r.verdict})\n${r.reply}`);
  process.exit(results.every((r) => r.ok) || mock ? 0 : 1);
}
const passed = letterPct >= 95 && !scamCalledSafe;
console.log(passed ? "\nLAUNCH GATE: PASS" : "\nLAUNCH GATE: FAIL");
process.exit(passed || mock ? 0 : 1);
