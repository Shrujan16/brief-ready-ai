import { Eraser, Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_REQUEST_LENGTH } from "@/lib/brief";

export const EXAMPLES = [
  "Build a modern website quickly",
  "Need a simple app ASAP, make it look nice",
  "Online store for my bakery, launch before Diwali, I will send photos",
];

interface Props {
  value: string;
  error: string | null;
  loading: boolean;
  onChange: (value: string) => void;
  onAnalyse: () => void;
  onClear: () => void;
  onExample: (example: string) => void;
}

export function RequestForm({ value, error, loading, onChange, onAnalyse, onClear, onExample }: Props) {
  const remaining = MAX_REQUEST_LENGTH - value.length;
  return (
    <form
      className="rounded-2xl border bg-card p-5 shadow-card sm:p-7"
      onSubmit={(e) => {
        e.preventDefault();
        onAnalyse();
      }}
    >
      <label htmlFor="request" className="block text-base font-semibold">
        Client request
      </label>
      <p id="request-help" className="mt-1 text-sm text-muted-foreground">
        Paste the message exactly as your client sent it.
      </p>
      <Textarea
        id="request"
        value={value}
        maxLength={MAX_REQUEST_LENGTH}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            onAnalyse();
          }
        }}
        placeholder="e.g. We need a new website for our studio, something modern, live by next month…"
        aria-describedby={error ? "request-help request-count request-error" : "request-help request-count"}
        aria-invalid={error ? true : undefined}
        className="mt-3 min-h-44 resize-y bg-card text-base leading-relaxed focus-visible:ring-2 md:text-base"
      />
      <div className="mt-2 flex items-start justify-between gap-4 text-sm">
        <p id="request-error" role="alert" className="font-medium text-destructive">
          {error}
        </p>
        <p
          id="request-count"
          className={remaining <= 0 ? "shrink-0 font-semibold text-destructive" : "shrink-0 text-muted-foreground"}
        >
          {value.length} / {MAX_REQUEST_LENGTH} characters
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          type="submit"
          size="lg"
          disabled={loading}
          className="bg-brand px-6 font-semibold text-brand-foreground hover:bg-brand/85"
        >
          {loading ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
          {loading ? "Analysing…" : "Analyse request"}
        </Button>
        <Button type="button" size="lg" variant="outline" className="bg-card px-6" onClick={onClear}>
          <Eraser aria-hidden />
          Clear
        </Button>
      </div>

      <div className="mt-6 border-t pt-5">
        <p id="examples-label" className="text-sm font-medium">
          Try an example
        </p>
        <ul aria-labelledby="examples-label" className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <li key={example}>
              <button
                type="button"
                disabled={loading}
                onClick={() => onExample(example)}
                className="cursor-pointer rounded-full border border-input bg-secondary px-3.5 py-1.5 text-left text-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60"
              >
                {example}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </form>
  );
}
