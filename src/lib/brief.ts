import { z } from "zod";

export const MAX_REQUEST_LENGTH = 4000;
export const TBC = "To be confirmed";

export const CATEGORIES = [
  "deliverable",
  "feature",
  "constraint",
  "date",
  "responsibility",
] as const;
export type Category = (typeof CATEGORIES)[number];
export type Status = "confirmed" | "unclear";
export type Priority = "high" | "medium" | "low";

export interface AnalysisItem {
  category: Category;
  text: string;
  status: Status;
  quote: string;
  note: string;
}
export interface MissingItem {
  topic: string;
  why_it_matters: string;
  priority: Priority;
  question: string;
}
export interface Analysis {
  items: AnalysisItem[];
  missing: MissingItem[];
  vague_terms: string[];
}
export type FallbackReason = "rate_limited" | "payment_required" | "unavailable";
export type AnalysisResult =
  | { analysis: Analysis; source: "ai" }
  | { analysis: Analysis; source: "basic"; reason: FallbackReason };

export const MAX_QUESTIONS = 6;
const MAX_UNCLEAR_TERMS = 4;

export const FALLBACK_MESSAGE: Record<FallbackReason, string> = {
  rate_limited:
    "The AI service is receiving too many requests right now (error 429). Please wait a minute and analyse again.",
  payment_required:
    "The AI credits for this app have run out (error 402). AI analysis will return once the app owner adds credits.",
  unavailable: "The AI service could not complete the analysis. Please try again in a moment.",
};

const RawItemSchema = z.object({
  category: z.enum(CATEGORIES),
  text: z.string(),
  status: z.enum(["confirmed", "unclear"]),
  quote: z.string(),
  note: z.string().catch(""),
});
const RawMissingSchema = z.object({
  topic: z.string(),
  why_it_matters: z.string().catch(""),
  priority: z.enum(["high", "medium", "low"]).catch("medium"),
  question: z.string(),
});
// The lists must be there; a single malformed entry is dropped instead of failing the analysis.
const RawAnalysisSchema = z.object({
  items: z.array(z.unknown()),
  missing: z.array(z.unknown()).catch([]),
  vague_terms: z.array(z.unknown()).catch([]),
});

/** Parses model output, tolerating markdown code fences or stray text around the JSON. */
export function parseModelJson(text: string): unknown {
  let body = text.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(body);
  if (fenced?.[1]) body = fenced[1].trim();
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("Model returned no JSON object");
    return JSON.parse(body.slice(start, end + 1));
  }
}

/** Words that sound like requirements but settle nothing. */
export const VAGUE_TERMS = [
  "as soon as possible",
  "state of the art",
  "user-friendly",
  "user friendly",
  "high quality",
  "asap",
  "modern",
  "simple",
  "quickly",
  "quick",
  "fast",
  "soon",
  "nice",
  "clean",
  "easy",
  "intuitive",
  "professional",
  "sleek",
  "basic",
  "minimal",
  "cheap",
  "affordable",
  "beautiful",
  "cool",
  "premium",
  "robust",
  "scalable",
  "urgent",
  "urgently",
  "etc",
];

const FILLER_WORDS = new Set(
  "a an the it its this that very really quite pretty and or but so make makes made be is are should must to need needs want wants please i we you look looks looking feel feels done do get as of in for with something".split(
    " ",
  ),
);

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function phrasePattern(phrase: string): string | null {
  const cleaned = phrase
    .trim()
    .replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, "")
    .trim();
  if (!cleaned) return null;
  const body = cleaned.split(/\s+/).map(escapeRe).join("\\s+");
  return `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`;
}

/** Where a quote appears word for word (case-insensitive) in the request, or null. */
export function findQuote(request: string, quote: string): { start: number; end: number } | null {
  const pattern = phrasePattern(quote);
  if (!pattern) return null;
  const match = new RegExp(pattern, "iu").exec(request);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

function findAll(request: string, phrase: string): { start: number; end: number }[] {
  const pattern = phrasePattern(phrase);
  if (!pattern) return [];
  const out: { start: number; end: number }[] = [];
  for (const m of request.matchAll(new RegExp(pattern, "giu"))) {
    out.push({ start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/** True when a quote says nothing concrete once vague words and filler are removed. */
export function isOnlyVague(quote: string, vagueTerms: string[]): boolean {
  let rest = quote.toLowerCase();
  const terms = [...vagueTerms, ...VAGUE_TERMS].sort((a, b) => b.length - a.length);
  for (const term of terms) {
    const pattern = phrasePattern(term.toLowerCase());
    if (pattern) rest = rest.replace(new RegExp(pattern, "giu"), " ");
  }
  const words = rest.match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.every((w) => FILLER_WORDS.has(w));
}

function detectVagueTerms(request: string, extra: string[] = []): string[] {
  const seen = new Set<string>();
  const covered: { start: number; end: number }[] = [];
  const out: string[] = [];
  const candidates = [...extra, ...VAGUE_TERMS].sort((a, b) => b.length - a.length);
  for (const term of candidates) {
    const hit = findQuote(request, term);
    if (!hit) continue;
    const found = request.slice(hit.start, hit.end);
    const key = found.toLowerCase();
    if (seen.has(key)) continue;
    if (covered.some((c) => hit.start >= c.start && hit.end <= c.end)) continue;
    seen.add(key);
    covered.push(hit);
    out.push(found);
  }
  return out;
}

const clip = (s: string, max: number) => s.trim().slice(0, max);

/**
 * Server-side guard: keeps only items whose quote really is in the request, and
 * downgrades "confirmed" items that rest on vague wording alone. Throws on malformed input.
 */
export function sanitizeAnalysis(request: string, raw: unknown): Analysis {
  const parsed = RawAnalysisSchema.parse(raw);
  const vague_terms = detectVagueTerms(
    request,
    parsed.vague_terms.filter(
      (t): t is string => typeof t === "string" && t.trim().length > 0 && t.trim().length <= 40,
    ),
  );

  const items: AnalysisItem[] = [];
  const seen = new Set<string>();
  for (const entry of parsed.items) {
    const result = RawItemSchema.safeParse(entry);
    if (!result.success) continue;
    const item = result.data;
    const text = clip(item.text, 240);
    if (!text) continue;
    const hit = findQuote(request, item.quote);
    if (!hit) continue; // quote not in the request: cannot be shown as stated
    const quote = request.slice(hit.start, hit.end);
    const key = `${item.category}|${text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let status = item.status;
    let note = clip(item.note, 300);
    if (status === "confirmed" && isOnlyVague(quote, vague_terms)) {
      status = "unclear";
      note = note || "The wording is vague, so this needs clarifying with the client.";
    }
    items.push({ category: item.category, text, status, quote, note });
    if (items.length >= 30) break;
  }

  const missing: MissingItem[] = [];
  for (const entry of parsed.missing) {
    const result = RawMissingSchema.safeParse(entry);
    if (!result.success) continue;
    const m = result.data;
    const question = clip(m.question, 240);
    const topic = clip(m.topic, 80);
    if (!question || !topic) continue;
    missing.push({ topic, why_it_matters: clip(m.why_it_matters, 300), priority: m.priority, question });
  }

  return { items, missing: limitMissing(missing, items), vague_terms };
}

/** Short unclear phrases worth asking about, most important (first found) first. */
function unclearTerms(items: AnalysisItem[]): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const item of items) {
    if (item.status !== "unclear" || item.quote.length > 60) continue;
    const key = item.quote.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    terms.push(item.quote);
    if (terms.length >= MAX_UNCLEAR_TERMS) break;
  }
  return terms;
}

/**
 * Keeps the total number of client questions at MAX_QUESTIONS: missing decisions by priority,
 * leaving one slot for the single merged question about unclear wording when there is any.
 */
function limitMissing(missing: MissingItem[], items: AnalysisItem[]): MissingItem[] {
  const slots = MAX_QUESTIONS - (unclearTerms(items).length > 0 ? 1 : 0);
  return [...missing]
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority])
    .slice(0, slots);
}

const DELIVERABLE_WORDS = [
  "online store",
  "landing page",
  "mobile app",
  "web app",
  "website",
  "web site",
  "e-commerce",
  "ecommerce",
  "dashboard",
  "portfolio",
  "newsletter",
  "brochure",
  "store",
  "shop",
  "blog",
  "logo",
  "app",
];

const STANDARD_MISSING: MissingItem[] = [
  {
    topic: "Pages and scope",
    why_it_matters: "Without a list of pages or screens, the size of the job cannot be estimated.",
    priority: "high",
    question: "Which pages or screens do you need?",
  },
  {
    topic: "Features",
    why_it_matters: "Features drive most of the effort and cost.",
    priority: "high",
    question: "What should people be able to do with it?",
  },
  {
    topic: "Deadline",
    why_it_matters: "A fixed date decides what can realistically be included.",
    priority: "high",
    question: "What is the exact date you need this live by?",
  },
  {
    topic: "Budget",
    why_it_matters: "The budget sets how much can be built and how.",
    priority: "high",
    question: "What budget have you set aside for this?",
  },
  {
    topic: "Content owner",
    why_it_matters: "Missing text and images are the most common cause of delays.",
    priority: "high",
    question: "Who will provide the text, images and other content, and by when?",
  },
  {
    topic: "Definition of done",
    why_it_matters: "Agreeing what finished means avoids endless revisions.",
    priority: "medium",
    question: "How will we both know the project is finished?",
  },
  {
    topic: "Platform",
    why_it_matters: "The platform affects cost, hosting and who can update it later.",
    priority: "medium",
    question: "Do you have a platform or existing tools this must work with?",
  },
];

/** Rule-based check used when the AI analysis is unavailable. Invents nothing. */
export function fallbackAnalysis(request: string): Analysis {
  const vague_terms = detectVagueTerms(request);
  const items: AnalysisItem[] = [];

  const covered: { start: number; end: number }[] = [];
  for (const word of DELIVERABLE_WORDS) {
    const hit = findQuote(request, word);
    if (!hit) continue;
    if (covered.some((c) => hit.start < c.end && hit.end > c.start)) continue;
    covered.push(hit);
    const quote = request.slice(hit.start, hit.end);
    items.push({
      category: "deliverable",
      text: quote.charAt(0).toUpperCase() + quote.slice(1),
      status: "confirmed",
      quote,
      note: "Mentioned in the request. Its scope is not defined yet.",
    });
  }

  for (const term of vague_terms) {
    items.push({
      category: "constraint",
      text: `“${term}” is not defined`,
      status: "unclear",
      quote: term,
      note: "Vague wording. Ask the client what this means in practice.",
    });
  }

  return {
    items,
    missing: limitMissing(
      STANDARD_MISSING.map((m) => ({ ...m })),
      items,
    ),
    vague_terms,
  };
}

export interface Segment {
  text: string;
  status: Status | null;
  vague: boolean;
}

/** Splits the request into runs for highlighting quotes and underlining vague terms. */
export function buildSegments(request: string, analysis: Analysis): Segment[] {
  const status = new Uint8Array(request.length);
  const vague = new Uint8Array(request.length);
  for (const item of analysis.items) {
    const hit = findQuote(request, item.quote);
    if (!hit) continue;
    const value = item.status === "unclear" ? 2 : 1;
    for (let i = hit.start; i < hit.end; i++) status[i] = Math.max(status[i] ?? 0, value);
  }
  for (const term of analysis.vague_terms) {
    for (const hit of findAll(request, term)) vague.fill(1, hit.start, hit.end);
  }
  const segments: Segment[] = [];
  let start = 0;
  for (let i = 1; i <= request.length; i++) {
    if (i < request.length && status[i] === status[start] && vague[i] === vague[start]) continue;
    const s = status[start];
    segments.push({
      text: request.slice(start, i),
      status: s === 2 ? "unclear" : s === 1 ? "confirmed" : null,
      vague: vague[start] === 1,
    });
    start = i;
  }
  return segments;
}

export const BRIEF_FIELDS = [
  { key: "summary", label: "Summary" },
  { key: "deliverables", label: "Deliverables" },
  { key: "features", label: "Features" },
  { key: "constraints", label: "Constraints" },
  { key: "dates", label: "Dates" },
  { key: "responsibilities", label: "Responsibilities" },
] as const;
export type BriefKey = (typeof BRIEF_FIELDS)[number]["key"];
export type BriefDraft = Record<BriefKey, string>;

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}
export interface Question {
  id: string;
  text: string;
  priority: Priority;
}

let idCounter = 0;
export const newId = () => `id-${++idCounter}`;

const confirmedTexts = (analysis: Analysis, category: Category) =>
  analysis.items.filter((i) => i.status === "confirmed" && i.category === category).map((i) => i.text);

const asList = (lines: string[]) => (lines.length ? lines.map((l) => `- ${l}`).join("\n") : TBC);

/** Draft brief built only from confirmed items; everything else is "To be confirmed". */
export function buildBrief(analysis: Analysis): BriefDraft {
  const deliverables = confirmedTexts(analysis, "deliverable");
  return {
    summary: deliverables.length ? `Requested: ${deliverables.join("; ")}.` : TBC,
    deliverables: asList(deliverables),
    features: asList(confirmedTexts(analysis, "feature")),
    constraints: asList(confirmedTexts(analysis, "constraint")),
    dates: asList(confirmedTexts(analysis, "date")),
    responsibilities: asList(confirmedTexts(analysis, "responsibility")),
  };
}

export function buildChecklist(analysis: Analysis): ChecklistItem[] {
  return confirmedTexts(analysis, "deliverable").map((text) => ({ id: newId(), text, done: false }));
}

const quoted = (terms: string[]) => {
  const parts = terms.map((t) => `“${t}”`);
  const last = parts.pop() ?? "";
  return parts.length ? `${parts.join(", ")} and ${last}` : last;
};

/**
 * At most MAX_QUESTIONS in total: high-priority missing decisions first, then one merged
 * question about the unclear wording, then any remaining missing decisions.
 */
export function buildQuestions(analysis: Analysis): Question[] {
  const fromMissing = (priorities: Priority[]): Question[] =>
    analysis.missing
      .filter((m) => priorities.includes(m.priority))
      .map((m) => ({ id: newId(), text: m.question, priority: m.priority }));
  const terms = unclearTerms(analysis.items);
  const merged: Question[] = terms.length
    ? [{ id: newId(), text: `What exactly do you mean by ${quoted(terms)}?`, priority: "medium" }]
    : [];
  const high = fromMissing(["high"]).slice(0, MAX_QUESTIONS - merged.length);
  const rest = sortQuestions(fromMissing(["medium", "low"]));
  return [...high, ...merged, ...rest].slice(0, MAX_QUESTIONS);
}

export const sortQuestions = (questions: Question[]) =>
  [...questions].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const filled = (value: string) => value.trim() || TBC;

export function formatBrief(brief: BriefDraft): string {
  return [
    "DRAFT BRIEF",
    ...BRIEF_FIELDS.map((f) => `${f.label}\n${filled(brief[f.key])}`),
  ].join("\n\n");
}

export function formatChecklist(items: ChecklistItem[]): string {
  const rows = items.filter((i) => i.text.trim());
  const body = rows.length
    ? rows.map((i) => `[${i.done ? "x" : " "}] ${i.text.trim()}`).join("\n")
    : TBC;
  return `DELIVERABLES CHECKLIST\n\n${body}`;
}

function groupedQuestions(questions: Question[]) {
  const rows = questions.filter((q) => q.text.trim());
  return (["high", "medium", "low"] as const)
    .map((p) => ({ priority: p, rows: rows.filter((q) => q.priority === p) }))
    .filter((g) => g.rows.length > 0);
}

export function formatQuestions(questions: Question[]): string {
  const groups = groupedQuestions(questions);
  const body = groups.length
    ? groups
        .map(
          (g) =>
            `${PRIORITY_LABEL[g.priority]} priority\n` +
            g.rows.map((q, i) => `${i + 1}. ${q.text.trim()}`).join("\n"),
        )
        .join("\n\n")
    : "No questions.";
  return `QUESTIONS FOR THE CLIENT\n\n${body}`;
}

export function formatAll(brief: BriefDraft, checklist: ChecklistItem[], questions: Question[]) {
  return [formatBrief(brief), formatChecklist(checklist), formatQuestions(questions)].join(
    "\n\n\n",
  );
}

export function formatMarkdown(
  request: string,
  brief: BriefDraft,
  checklist: ChecklistItem[],
  questions: Question[],
): string {
  const rows = checklist.filter((i) => i.text.trim());
  const groups = groupedQuestions(questions);
  return [
    "# Project brief (draft)",
    "## Original request",
    request
      .split("\n")
      .map((l) => `> ${l}`)
      .join("\n"),
    "## Draft brief",
    ...BRIEF_FIELDS.map((f) => `### ${f.label}\n\n${filled(brief[f.key])}`),
    "## Deliverables checklist",
    rows.length ? rows.map((i) => `- [${i.done ? "x" : " "}] ${i.text.trim()}`).join("\n") : TBC,
    "## Questions for the client",
    groups.length
      ? groups
          .map(
            (g) =>
              `### ${PRIORITY_LABEL[g.priority]} priority\n\n` +
              g.rows.map((q, i) => `${i + 1}. ${q.text.trim()}`).join("\n"),
          )
          .join("\n\n")
      : "No questions.",
    "",
  ].join("\n\n");
}
