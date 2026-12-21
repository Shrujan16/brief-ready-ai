# BriefReady

Turn a vague project request into a clear, editable brief, without guessing what the client meant.

**Live demo:** https://brief-ready-ai.lovable.app
**Team:** Team SMACKS · Nagarjuna College of Engineering and Technology, Bengaluru
**Event:** BriefReady Project Brief Review, Round 2 (The Build)

## The problem

Freelancers and small teams often receive project requests by chat or email that leave out the pages, features, content, deadline or definition of done. A request like "Build a modern website quickly" does not say how many pages are needed, what the site must do, who provides the content or what "quickly" means. BriefReady surfaces those gaps before work begins instead of silently inventing details.

## What it does

1. Paste one client request (up to 4000 characters), or try an example.
2. The app shows the original wording beside a review of it.
3. Every point is labelled **Confirmed**, **Unclear** or **Missing**. Confirmed and Unclear points quote the client's exact words.
4. Vague terms such as "modern", "simple" and "ASAP" are flagged.
5. A draft brief is built only from confirmed details. Unresolved fields read "To be confirmed".
6. A deliverables checklist and a prioritised list of questions for the client are generated.
7. Everything is editable. Copy the brief, checklist, questions or everything, or download a `.md` file.

## Completed features

- Paste input with character counter and three example requests
- Original request shown with highlighted quotes and vague terms
- Confirmed / Unclear / Missing review, with text labels and icons (not colour alone)
- Word-for-word quote validation of AI output
- Editable draft brief with "To be confirmed" fields
- Editable deliverables checklist (tick, edit, add, delete)
- Prioritised client questions (edit, re-prioritise, add, delete)
- Copy brief, checklist, questions or all; download as Markdown
- Rule-based fallback if the AI call fails, with a visible notice
- No login, no stored requests

## How it works

```
Browser (React) -> Edge function "analyze-request" -> AI model (structured JSON)
                                   |
                         quote validator (rejects quotes not found
                         word for word in the request)
                                   |
                         review screen, editable brief, checklist, questions
```

If the AI call fails, a local rule-based check (vague-term list and standard missing-decision questions) runs and the app says so on screen.

## Technology

| Area | Choice |
| --- | --- |
| Front end | React, TypeScript, Tailwind CSS, Vite |
| Back end | Edge function (Lovable Cloud) that keeps the API key private |
| AI model | Gemini 3.8 Flash through the Lovable AI gateway, structured JSON output |
| Hosting | Lovable |

## AI and tool disclosure

- The app was built with **Lovable**, an AI app builder, using prompts written by the team with help from Claude (Anthropic) for planning and prompt drafting.
- The in-app analysis uses an AI model (see table above).
- No datasets, templates or external services beyond the above are used. Open-source libraries are those installed by the Lovable React/Vite/Tailwind project template.

## Run locally

```bash
npm install
npm run dev
```

The AI analysis needs the Lovable Cloud edge function and its AI gateway configuration. Without it the app runs in fallback mode (rule-based checks only).

## Privacy and responsible design

- Requests are sent to the AI model for analysis and are not stored by BriefReady.
- Input length is capped; the API key is never exposed to the browser.
- The app never presents an assumption as a fact. Items without a verified quote are dropped or downgraded.
- Everything is editable and nothing is sent to the client automatically.

## Changes from the Round 1 plan

*(Fill in with the real changes you made, for example: added fallback mode, merged duplicate questions, chose Lovable Cloud edge function instead of a separate server.)*

## Planned for Round 3

1. **Client answer loop:** paste the client's reply and the brief updates, with changes tracked.
2. **Conflict and risk detection:** flag contradictions such as "simple" with a long feature list, or a short deadline with a large scope.
3. **Save and share:** sign-in, saved brief history, a read-only share link, and export to PDF or Word.

## Team contributions

| Member | Contribution |
| --- | --- |
| C Shrujan Reddy (Team Leader) | Product lead, integration, deployment, submission |
| ShivaPrasad Pattanshetti | Analysis logic: extraction rules and quote check |
| Manya K | UI/UX design |
| Amaresh S | Front end |
| Kusumanjali N T | Research and documentation |
| Sharan KS | Testing and quality |

*(Edit this table so it matches what each person actually did.)*

## Known limitations

- Analysis quality depends on the AI model and on how much the request says.
- One request at a time; no saved history yet.
- Fallback mode finds vague terms and standard gaps but cannot extract detailed items.
