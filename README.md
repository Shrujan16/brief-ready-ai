# BriefReady

Turn a vague project request into a clear brief.

A freelancer pastes a client's request. BriefReady returns a review that separates **Confirmed** requirements, **Unclear** wording and **Missing** decisions, quotes the original request, and produces an editable draft brief, a deliverables checklist and prioritised questions for the client. It never presents an assumption as a fact: every confirmed or unclear point must carry a quote that appears word for word in the request.

No login, no sign-up, no stored data.

## How it works

1. The browser sends the request text to the `analyze-request` server function (`src/lib/analyze-request.functions.ts`).
2. The server function asks the AI model for strict structured JSON (`items`, `missing`, `vague_terms`).
3. Server-side validation (`sanitizeAnalysis` in `src/lib/brief.ts`) drops any item whose quote is not found in the request, downgrades "confirmed" items that rest only on vague wording, and limits the questions for the client to 6 in total (high-priority missing decisions first, then one merged question about unclear wording).
4. Only if the AI call really fails (including rate limit 429 and out-of-credits 402, each with its own message), a local rule-based check runs instead and the page shows "AI analysis unavailable, showing basic checks." When the AI was used, the page says so.
5. Requests are capped at 4000 characters and are not stored or logged.

## Tools

- [Lovable](https://lovable.dev) for building and hosting
- Lovable AI Gateway for the model call

## AI model

- `google/gemini-3.8-flash` (Google Gemini 3.8 Flash, the replacement for the retired Gemini 2.5 Flash) through the Lovable AI Gateway, with JSON-schema structured output

## Libraries

- React 19 and TypeScript
- TanStack Start, TanStack Router and TanStack Query
- Tailwind CSS v4
- shadcn/ui components on Radix UI primitives
- `@lovable.dev/ai-gateway` (AI Gateway SDK)
- Zod (input and output validation)
- lucide-react (icons)
- sonner (toasts)
- Vite and Vitest
- Inter typeface (Google Fonts)

## Development

```sh
bun install
bun run dev
bun run test
```

The AI call needs the `LOVABLE_API_KEY` secret on the server; without it the app falls back to the basic checks.
