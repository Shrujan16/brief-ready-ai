import { describe, expect, it } from "vitest";

import {
  TBC,
  buildBrief,
  buildChecklist,
  buildQuestions,
  buildSegments,
  fallbackAnalysis,
  parseModelJson,
  sanitizeAnalysis,
} from "@/lib/brief";

const REQUEST = "Online store for my bakery, launch before Diwali, make it look nice ASAP";

const base = { missing: [], vague_terms: [] };
const item = (over: Record<string, string>) => ({
  category: "deliverable",
  text: "Online store",
  status: "confirmed",
  quote: "Online store",
  note: "",
  ...over,
});

describe("sanitizeAnalysis", () => {
  it("drops items whose quote is not in the request word for word", () => {
    const out = sanitizeAnalysis(REQUEST, {
      ...base,
      items: [item({}), item({ text: "Five pages", quote: "five pages" })],
    });
    expect(out.items.map((i) => i.text)).toEqual(["Online store"]);
  });

  it("matches quotes case-insensitively but not inside other words", () => {
    const out = sanitizeAnalysis(REQUEST, {
      ...base,
      items: [item({ quote: "ONLINE STORE" }), item({ text: "Bake", quote: "bake" })],
    });
    expect(out.items).toHaveLength(1);
    expect(out.items[0]?.quote).toBe("Online store");
  });

  it("downgrades a confirmed item that rests only on vague wording", () => {
    const out = sanitizeAnalysis(REQUEST, {
      ...base,
      items: [item({ category: "date", text: "Deliver immediately", quote: "ASAP" })],
    });
    expect(out.items[0]?.status).toBe("unclear");
  });

  it("keeps at most 6 missing decisions, highest priority first", () => {
    const missing = Array.from({ length: 9 }, (_, i) => ({
      topic: `Topic ${i}`,
      why_it_matters: "",
      priority: i < 2 ? "low" : "high",
      question: `Question ${i}?`,
    }));
    const out = sanitizeAnalysis(REQUEST, { items: [], missing, vague_terms: [] });
    expect(out.missing).toHaveLength(6);
    expect(out.missing.every((m) => m.priority === "high")).toBe(true);
  });

  it("drops one malformed item without failing the whole analysis", () => {
    const out = sanitizeAnalysis(REQUEST, { ...base, items: [item({}), { text: 42 }] });
    expect(out.items).toHaveLength(1);
  });

  it("rejects malformed model output", () => {
    expect(() => sanitizeAnalysis(REQUEST, { items: "nope" })).toThrow();
  });
});

describe("draft brief", () => {
  it("is built only from confirmed items and marks the rest To be confirmed", () => {
    const analysis = sanitizeAnalysis(REQUEST, {
      ...base,
      items: [
        item({}),
        item({ category: "feature", text: "Looks nice", status: "unclear", quote: "look nice" }),
      ],
    });
    const brief = buildBrief(analysis);
    expect(brief.deliverables).toBe("- Online store");
    expect(brief.features).toBe(TBC);
    expect(brief.dates).toBe(TBC);
    expect(buildChecklist(analysis).map((c) => c.text)).toEqual(["Online store"]);
  });
});

describe("fallbackAnalysis", () => {
  it("flags vague terms and asks standard questions without inventing facts", () => {
    const out = fallbackAnalysis("Build a modern website quickly");
    expect(out.vague_terms.map((t) => t.toLowerCase()).sort()).toEqual(["modern", "quickly"]);
    expect(out.items.filter((i) => i.status === "confirmed").map((i) => i.quote)).toEqual([
      "website",
    ]);
    expect(out.missing.filter((m) => m.priority === "high").length).toBeLessThanOrEqual(6);
    for (const i of out.items) expect("Build a modern website quickly").toContain(i.quote);
  });
});

describe("buildSegments", () => {
  it("reassembles the request and marks unclear and vague runs", () => {
    const analysis = fallbackAnalysis(REQUEST);
    const segments = buildSegments(REQUEST, analysis);
    expect(segments.map((s) => s.text).join("")).toBe(REQUEST);
    expect(segments.find((s) => s.text === "ASAP")).toMatchObject({ status: "unclear", vague: true });
    expect(segments.find((s) => s.text === "Online store")?.status).toBe("confirmed");
  });
});

describe("parseModelJson", () => {
  it("strips markdown fences before parsing", () => {
    expect(parseModelJson('```json\n{"items": []}\n```')).toEqual({ items: [] });
    expect(parseModelJson('Here you go:\n```\n{"items": []}\n```')).toEqual({ items: [] });
    expect(parseModelJson('{"items": []}')).toEqual({ items: [] });
  });

  it("throws when there is no JSON", () => {
    expect(() => parseModelJson("Sorry, I cannot help.")).toThrow();
  });
});

describe("buildQuestions", () => {
  const missing = (n: number, priority: string) =>
    Array.from({ length: n }, (_, i) => ({
      topic: `${priority} ${i}`,
      why_it_matters: "",
      priority,
      question: `${priority} question ${i}?`,
    }));
  const unclear = (quote: string) =>
    item({ category: "constraint", text: `${quote} undefined`, status: "unclear", quote });

  it("returns at most 6 questions: high-priority missing first, then one merged unclear question", () => {
    const analysis = sanitizeAnalysis(REQUEST, {
      items: [unclear("nice"), unclear("ASAP")],
      missing: [...missing(2, "medium"), ...missing(7, "high")],
      vague_terms: [],
    });
    const questions = buildQuestions(analysis);
    expect(questions).toHaveLength(6);
    expect(questions.slice(0, 5).every((q) => q.priority === "high")).toBe(true);
    expect(questions[5]?.text).toBe("What exactly do you mean by “nice” and “ASAP”?");
  });

  it("merges all unclear terms into a single question", () => {
    const analysis = fallbackAnalysis("Need a simple app ASAP, make it look nice");
    const questions = buildQuestions(analysis);
    expect(questions.length).toBeLessThanOrEqual(6);
    expect(questions.filter((q) => q.text.startsWith("What exactly do you mean by"))).toHaveLength(1);
  });
});
