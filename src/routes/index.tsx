import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { FileText, Info, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { HighlightedRequest } from "@/components/brief/HighlightedRequest";
import { RequestForm } from "@/components/brief/RequestForm";
import { ReviewPanel } from "@/components/brief/ReviewPanel";
import { Workspace } from "@/components/brief/Workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { analyzeRequest } from "@/lib/analyze-request.functions";
import {
  FALLBACK_MESSAGE,
  MAX_REQUEST_LENGTH,
  fallbackAnalysis,
  type AnalysisResult,
} from "@/lib/brief";

const TITLE = "BriefReady: turn a vague project request into a clear brief";
const DESCRIPTION =
  "Paste a client's project request and get a draft brief that separates what is confirmed, unclear and missing, with a checklist and questions to send back.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Run = AnalysisResult & { id: number; request: string };

function Index() {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const runCount = useRef(0);
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const analyse = useServerFn(analyzeRequest);

  const mutation = useMutation({
    mutationFn: async (request: string): Promise<AnalysisResult> => {
      try {
        return await analyse({ data: { text: request } });
      } catch {
        // The server could not be reached: run the same basic checks in the browser.
        return { analysis: fallbackAnalysis(request), source: "basic", reason: "unavailable" };
      }
    },
    onSuccess: (result, request) => {
      runCount.current += 1;
      setRun({ ...result, request, id: runCount.current });
    },
  });

  useEffect(() => {
    if (run) resultsRef.current?.focus();
  }, [run]);

  function start(value: string) {
    const request = value.trim();
    if (!request) {
      setError("Paste a client request first, or try one of the examples below.");
      return;
    }
    if (request.length > MAX_REQUEST_LENGTH) {
      setError(`Please shorten the request to ${MAX_REQUEST_LENGTH} characters or fewer.`);
      return;
    }
    setError(null);
    setRun(null);
    mutation.mutate(request);
  }

  function clear() {
    setText("");
    setError(null);
    setRun(null);
    mutation.reset();
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-5 sm:px-6">
          <span className="grid size-10 shrink-0 place-content-center rounded-xl bg-primary text-brand" aria-hidden>
            <FileText className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">BriefReady</h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              Turn a vague project request into a clear brief.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <RequestForm
          value={text}
          error={error}
          loading={mutation.isPending}
          onChange={(value) => {
            setText(value);
            if (error) setError(null);
          }}
          onAnalyse={() => start(text)}
          onClear={clear}
          onExample={(example) => {
            setText(example);
            start(example);
          }}
        />

        <div aria-live="polite" className="sr-only">
          {mutation.isPending ? "Analysing the request…" : run ? "Analysis ready." : ""}
        </div>

        {mutation.isPending && <LoadingSkeleton />}

        {!mutation.isPending && !run && <EmptyState />}

        {run && (
          <div className="space-y-6">
            <h2 ref={resultsRef} tabIndex={-1} className="sr-only">
              Results
            </h2>
            {run.source === "basic" ? (
              <div
                role="status"
                data-testid="analysis-source"
                className="flex items-start gap-3 rounded-xl border border-unclear bg-unclear-soft p-4 text-sm"
              >
                <Info className="mt-0.5 size-4 shrink-0 text-unclear" aria-hidden />
                <p>
                  <span className="font-semibold">AI analysis unavailable, showing basic checks.</span>{" "}
                  {FALLBACK_MESSAGE[run.reason]}
                </p>
              </div>
            ) : (
              <div
                role="status"
                data-testid="analysis-source"
                className="flex items-start gap-3 rounded-xl border border-confirmed bg-confirmed-soft p-4 text-sm"
              >
                <Sparkles className="mt-0.5 size-4 shrink-0 text-confirmed" aria-hidden />
                <p>
                  <span className="font-semibold">AI analysis used.</span> Every quoted point was checked
                  word for word against your request.
                </p>
              </div>
            )}
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <div className="lg:sticky lg:top-6">
                <HighlightedRequest request={run.request} analysis={run.analysis} />
              </div>
              <div className="space-y-6">
                <ReviewPanel analysis={run.analysis} />
                <Workspace key={run.id} request={run.request} analysis={run.analysis} />
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t bg-card">
        <p className="mx-auto w-full max-w-6xl px-4 py-5 text-sm text-muted-foreground sm:px-6">
          Your request is analysed by an AI model and is not stored by BriefReady. Built with Lovable.
        </p>
      </footer>
    </div>
  );
}

function EmptyState() {
  return (
    <section className="rounded-2xl border border-dashed border-input p-8 text-center sm:p-12">
      <h2 className="text-lg font-semibold">Your brief will appear here</h2>
      <p className="mx-auto mt-2 max-w-xl text-muted-foreground">
        Paste a request above or pick an example. You will see what is confirmed, what is unclear and
        what is missing, plus a draft brief, a checklist and questions to send back to your client.
      </p>
    </section>
  );
}

function LoadingSkeleton() {
  return (
    <div data-testid="loading" className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="space-y-3 rounded-2xl border bg-card p-6 shadow-card">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
      </div>
      <div className="space-y-4 rounded-2xl border bg-card p-6 shadow-card">
        <Skeleton className="h-5 w-28" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2 rounded-xl border p-4">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}
