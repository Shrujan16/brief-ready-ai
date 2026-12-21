import { CheckCircle2, CircleDashed, HelpCircle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { PRIORITY_LABEL, type Analysis, type AnalysisItem } from "@/lib/brief";

const CATEGORY_LABEL: Record<AnalysisItem["category"], string> = {
  deliverable: "Deliverable",
  feature: "Feature",
  constraint: "Constraint",
  date: "Date",
  responsibility: "Responsibility",
};

const TONE = {
  confirmed: { icon: CheckCircle2, text: "text-confirmed", bg: "bg-confirmed-soft", border: "border-l-confirmed" },
  unclear: { icon: HelpCircle, text: "text-unclear", bg: "bg-unclear-soft", border: "border-l-unclear" },
  missing: { icon: CircleDashed, text: "text-missing", bg: "bg-missing-soft", border: "border-l-missing" },
} satisfies Record<string, { icon: LucideIcon; text: string; bg: string; border: string }>;
type Tone = keyof typeof TONE;

function Group({
  tone,
  title,
  hint,
  count,
  empty,
  children,
}: {
  tone: Tone;
  title: string;
  hint: string;
  count: number;
  empty: string;
  children: ReactNode;
}) {
  const t = TONE[tone];
  const Icon = t.icon;
  return (
    <div data-testid={`group-${tone}`}>
      <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm ${t.bg} ${t.text}`}>
          <Icon className="size-4" aria-hidden />
          {title}
        </span>
        <span className="text-sm font-normal text-muted-foreground">
          {count} · {hint}
        </span>
      </h3>
      {count === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-3">{children}</ul>
      )}
    </div>
  );
}

function Point({ tone, label, children }: { tone: Tone; label: string; children: ReactNode }) {
  const t = TONE[tone];
  const Icon = t.icon;
  return (
    <li className={`rounded-xl border border-l-4 bg-card p-4 ${t.border}`}>
      <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${t.text}`}>
        <Icon className="size-3.5" aria-hidden />
        {label}
      </p>
      {children}
    </li>
  );
}

function ItemPoint({ item }: { item: AnalysisItem }) {
  const tone = item.status;
  return (
    <Point tone={tone} label={`${tone === "confirmed" ? "Confirmed" : "Unclear"} · ${CATEGORY_LABEL[item.category]}`}>
      <p className="mt-1.5 font-medium">{item.text}</p>
      <blockquote className="mt-2 border-l-2 border-input pl-3 text-sm italic">
        <span className="sr-only">Quote from the request: </span>“{item.quote}”
      </blockquote>
      {item.note && <p className="mt-2 text-sm text-muted-foreground">{item.note}</p>}
    </Point>
  );
}

export function ReviewPanel({ analysis }: { analysis: Analysis }) {
  const confirmed = analysis.items.filter((i) => i.status === "confirmed");
  const unclear = analysis.items.filter((i) => i.status === "unclear");
  return (
    <section aria-labelledby="review-heading" className="rounded-2xl border bg-card p-5 shadow-card sm:p-6">
      <h2 id="review-heading" className="text-lg font-semibold">
        Review
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Only what the client actually wrote counts as confirmed.
      </p>
      <div className="mt-5 space-y-7">
        <Group
          tone="confirmed"
          title="Confirmed"
          hint="stated clearly in the request"
          count={confirmed.length}
          empty="Nothing in the request is specific enough to treat as confirmed yet."
        >
          {confirmed.map((item, i) => (
            <ItemPoint key={i} item={item} />
          ))}
        </Group>
        <Group
          tone="unclear"
          title="Unclear"
          hint="mentioned, but vague or ambiguous"
          count={unclear.length}
          empty="No vague wording found."
        >
          {unclear.map((item, i) => (
            <ItemPoint key={i} item={item} />
          ))}
        </Group>
        <Group
          tone="missing"
          title="Missing"
          hint="decisions the request does not settle"
          count={analysis.missing.length}
          empty="No missing decisions found."
        >
          {analysis.missing.map((m, i) => (
            <Point key={i} tone="missing" label={`Missing · ${PRIORITY_LABEL[m.priority]} priority`}>
              <p className="mt-1.5 font-medium">{m.topic}</p>
              {m.why_it_matters && <p className="mt-1 text-sm text-muted-foreground">{m.why_it_matters}</p>}
              <p className="mt-2 text-sm">
                <span className="font-medium">Ask: </span>
                {m.question}
              </p>
            </Point>
          ))}
        </Group>
      </div>
    </section>
  );
}
