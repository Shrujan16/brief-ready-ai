import { ClipboardCopy, Download, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  BRIEF_FIELDS,
  PRIORITY_LABEL,
  buildBrief,
  buildChecklist,
  buildQuestions,
  formatAll,
  formatBrief,
  formatChecklist,
  formatMarkdown,
  formatQuestions,
  newId,
  sortQuestions,
  type Analysis,
  type Priority,
} from "@/lib/brief";

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard API can be blocked inside embedded previews: fall back to a selection copy.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (!ok) {
      toast.error("Could not copy. Please select the text and copy it manually.");
      return;
    }
  }
  toast.success(`${label} copied to clipboard`);
}

function downloadMarkdown(content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "project-brief.md";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast.success("Brief downloaded as project-brief.md");
}

function Card({ id, title, hint, children }: { id: string; title: string; hint: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-2xl border bg-card p-5 shadow-card sm:p-6">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function AddRow({ label, placeholder, onAdd }: { label: string; placeholder: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  return (
    <form
      className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text.trim());
        setText("");
      }}
    >
      <Input aria-label={label} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
      <Button type="submit" variant="outline" className="bg-card">
        <Plus aria-hidden />
        Add
      </Button>
    </form>
  );
}

export function Workspace({ request, analysis }: { request: string; analysis: Analysis }) {
  const [brief, setBrief] = useState(() => buildBrief(analysis));
  const [checklist, setChecklist] = useState(() => buildChecklist(analysis));
  const [questions, setQuestions] = useState(() => buildQuestions(analysis));

  return (
    <>
      <Card
        id="brief-heading"
        title="Draft brief"
        hint="Built only from confirmed points. Edit any field as the client answers."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {BRIEF_FIELDS.map((field) => (
            <div key={field.key} className={field.key === "summary" ? "sm:col-span-2" : ""}>
              <label htmlFor={`brief-${field.key}`} className="text-sm font-semibold">
                {field.label}
              </label>
              <Textarea
                id={`brief-${field.key}`}
                value={brief[field.key]}
                rows={field.key === "summary" ? 2 : 3}
                onChange={(e) => setBrief((b) => ({ ...b, [field.key]: e.target.value }))}
                className="mt-1.5 bg-card text-sm leading-relaxed focus-visible:ring-2"
              />
            </div>
          ))}
        </div>
      </Card>

      <Card
        id="checklist-heading"
        title="Deliverables checklist"
        hint="Tick items off, reword them, or add your own."
      >
        {checklist.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No deliverables are confirmed yet. Add them here once the client confirms them.
          </p>
        ) : (
          <ul className="space-y-2">
            {checklist.map((item, index) => (
              <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                <Checkbox
                  className="size-5"
                  checked={item.done}
                  aria-label={`Mark deliverable ${index + 1} as done`}
                  onCheckedChange={(checked) =>
                    setChecklist((list) => list.map((i) => (i.id === item.id ? { ...i, done: checked === true } : i)))
                  }
                />
                <Input
                  aria-label={`Deliverable ${index + 1}`}
                  value={item.text}
                  className={item.done ? "line-through" : ""}
                  onChange={(e) =>
                    setChecklist((list) => list.map((i) => (i.id === item.id ? { ...i, text: e.target.value } : i)))
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete deliverable ${index + 1}`}
                  onClick={() => setChecklist((list) => list.filter((i) => i.id !== item.id))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <AddRow
          label="New deliverable"
          placeholder="Add a deliverable…"
          onAdd={(text) => setChecklist((list) => [...list, { id: newId(), text, done: false }])}
        />
      </Card>

      <Card
        id="questions-heading"
        title="Questions for the client"
        hint="Most important first. Edit, re-prioritise, delete or add your own."
      >
        {questions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No questions yet. Add your own below.</p>
        ) : (
          <ul className="space-y-2">
            {questions.map((q, index) => (
              <li
                key={q.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto]"
              >
                <div className="col-span-2 sm:col-span-1">
                  <Select
                    value={q.priority}
                    onValueChange={(value) =>
                      setQuestions((list) =>
                        sortQuestions(list.map((i) => (i.id === q.id ? { ...i, priority: value as Priority } : i))),
                      )
                    }
                  >
                    <SelectTrigger aria-label={`Priority of question ${index + 1}`} className="bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(["high", "medium", "low"] as const).map((p) => (
                        <SelectItem key={p} value={p}>
                          {PRIORITY_LABEL[p]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Textarea
                  rows={1}
                  aria-label={`Question ${index + 1}`}
                  value={q.text}
                  className="field-sizing-content min-h-9 resize-none bg-card py-1.5 focus-visible:ring-2"
                  onChange={(e) =>
                    setQuestions((list) => list.map((i) => (i.id === q.id ? { ...i, text: e.target.value } : i)))
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete question ${index + 1}`}
                  onClick={() => setQuestions((list) => list.filter((i) => i.id !== q.id))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <AddRow
          label="New question"
          placeholder="Add your own question…"
          onAdd={(text) =>
            setQuestions((list) => sortQuestions([...list, { id: newId(), text, priority: "medium" }]))
          }
        />
      </Card>

      <section aria-labelledby="export-heading" className="rounded-2xl border bg-card p-5 shadow-card sm:p-6">
        <h2 id="export-heading" className="text-lg font-semibold">
          Copy or download
        </h2>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="bg-card" onClick={() => copyText(formatBrief(brief), "Brief")}>
            <ClipboardCopy aria-hidden />
            Copy brief
          </Button>
          <Button
            type="button"
            variant="outline"
            className="bg-card"
            onClick={() => copyText(formatChecklist(checklist), "Checklist")}
          >
            <ClipboardCopy aria-hidden />
            Copy checklist
          </Button>
          <Button
            type="button"
            variant="outline"
            className="bg-card"
            onClick={() => copyText(formatQuestions(questions), "Questions")}
          >
            <ClipboardCopy aria-hidden />
            Copy questions
          </Button>
          <Button type="button" onClick={() => copyText(formatAll(brief, checklist, questions), "Everything")}>
            <ClipboardCopy aria-hidden />
            Copy all
          </Button>
          <Button
            type="button"
            className="bg-brand font-semibold text-brand-foreground hover:bg-brand/85"
            onClick={() => downloadMarkdown(formatMarkdown(request, brief, checklist, questions))}
          >
            <Download aria-hidden />
            Download as .md
          </Button>
        </div>
      </section>
    </>
  );
}
