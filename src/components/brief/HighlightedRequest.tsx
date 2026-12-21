import { CheckCircle2, HelpCircle, Underline } from "lucide-react";

import { buildSegments, type Analysis } from "@/lib/brief";

export function HighlightedRequest({ request, analysis }: { request: string; analysis: Analysis }) {
  const segments = buildSegments(request, analysis);
  return (
    <section aria-labelledby="original-heading" className="rounded-2xl border bg-card p-5 shadow-card sm:p-6">
      <h2 id="original-heading" className="text-lg font-semibold">
        Original request
      </h2>
      <p data-testid="original-request" className="mt-3 whitespace-pre-wrap break-words text-base leading-8">
        {segments.map((segment, i) => {
          const vague = segment.vague ? "mark-vague" : "";
          if (!segment.status) {
            return segment.vague ? (
              <span key={i} className={vague} title="Vague term">
                {segment.text}
              </span>
            ) : (
              segment.text
            );
          }
          const confirmed = segment.status === "confirmed";
          return (
            <mark
              key={i}
              className={`${confirmed ? "mark-confirmed" : "mark-unclear"} ${vague}`}
              title={confirmed ? "Confirmed" : "Unclear"}
            >
              <span className="sr-only">{confirmed ? "Confirmed: " : "Unclear: "}</span>
              {segment.text}
            </mark>
          );
        })}
      </p>
      <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t pt-4 text-sm" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <CheckCircle2 className="size-4 text-confirmed" aria-hidden />
          <span className="mark-confirmed">Confirmed</span>
        </li>
        <li className="flex items-center gap-1.5">
          <HelpCircle className="size-4 text-unclear" aria-hidden />
          <span className="mark-unclear">Unclear</span>
        </li>
        <li className="flex items-center gap-1.5">
          <Underline className="size-4 text-unclear" aria-hidden />
          <span className="mark-vague">Vague term</span>
        </li>
      </ul>
    </section>
  );
}
