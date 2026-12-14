# RepoMaster AI

A personal GitHub codebase study workspace. Learn what your projects actually do, trace architecture and source, practice technical interviews, and explain engineering decisions with evidence instead of memorizing answers.

**Version 0.2 — Vercel-ready, single-owner application.** The public demo works without any API keys. Real imports and AI requests require an owner password.

## Deploy to Vercel (recommended)

1. On Vercel, choose **Add New → Project** and import `nHallecn/repomaster-ai` from GitHub. For testing a pull request, use the branch's Preview deployment; use `main` for production after reviewing/merging.
2. Use the repository root, **Other** framework preset and Node.js **22.x**. The included `vercel.json` sets build command `npm run build`, static output `public`, and a 60-second maximum for the Node function. Do not set a long-running start command on Vercel.
3. Set the following **server-side** environment variables in Project Settings. Apply to each intended environment (Preview and/or Production), then deploy/redeploy. Never prefix credentials with a client-public variable name.

| Variable | Required? | Purpose |
| --- | --- | --- |
| `APP_PASSWORD` | For real imports and AI | Unique random password, **at least 24 characters**, preferably 32+ random bytes. Set a different secret per deployment environment. Blank or too short = demo-only. |
| `GITHUB_TOKEN` | Optional | Fine-grained token with read-only Contents access to only the repositories you intend to study. Private repos require access. Optional for public repositories; unauthenticated limits are low. |
| `OPENAI_API_KEY` | Optional | Enables tutoring with OpenAI. Separate API charges apply; set a project budget. |
| `OPENAI_MODEL` | Optional | Defaults to `gpt-4.1-mini`; choose a model available to your API account. |

4. Open the Vercel URL. Start with **Explore demo project**, then unlock the owner workspace and import your repository. Check the **Architecture**, **Code explorer**, **Guided learning**, **Interview practice**, and **AI tutor** tabs.
5. If using private source or paid API keys, enable appropriate Vercel Deployment Protection / Firewall rate limiting where available. This is a single-owner personal tool, not a multi-user service.

**Deployment verification:** on the actual preview, open `/api/workspace` and confirm JSON status, unlock with your configured password, import a small public repo, verify a pinned source link, check practice progress across reloads, then preview and authorize an AI question. This repository provides deployable configuration; a live preview still requires your Vercel account and environment variables.

## Local development

Requires Node.js 22.x (compatible newer Node versions may also work). No third-party runtime dependencies.

```sh
npm ci
npm run build
npm test
npm start
```

Open http://127.0.0.1:3030. Copy `.env.example` to `.env` and configure the same variables for live imports and optional AI. For Windows PowerShell use `Copy-Item .env.example .env`.

Generate a random password locally, e.g. `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Never commit the result or your API tokens. Keep the password in your password manager.

## Learning features

- **GitHub import:** read-only snapshot pinned to a commit; optional branch/tag/SHA and folder/file focus for larger projects. Tracks sampled/eligible counts, read errors, and incomplete imports.
- **Technology map:** npm dependencies and language/tool file signals, entry scripts, source references. Covers React, Next.js, Node, Express, NestJS, TypeScript, Prisma, PostgreSQL client, MongoDB, Supabase, Vue, Svelte, Redis, React Native, Java, Python, Go, Rust, Docker and more. Non-JS signals are limited to file/manifest detection.
- **Architecture explorer:** heuristic layers, resolved relative module imports and observed Express/Fastify-style route declarations or Next.js route handlers. Select a source link to inspect the evidence.
- **Code explorer:** search file names and source text, numbered source, detected symbols/signals and direct links to the pinned GitHub revision.
- **Guided learning:** evidence-linked lessons from documentation/configuration through frontend, backend, data, shared modules and tests.
- **Interview practice:** prompts tied to dependencies, files and routes; self-assessment, optional AI evaluation, and independent-explanation status.
- **AI tutor:** architecture/pitch, file walkthrough, concept lesson, mock interview, debugging exercise, Q&A, feedback. Selects relevant bounded excerpts by lexical relevance and direct file connections. Preview, deselect and explicitly authorize the exact excerpts sent to the provider.
- **Progress:** per-sample checklist and question self-ratings saved in the current browser. Source, API keys and written answers are not saved in browser storage. Self-reported completion is not a validated competence score.

## Architecture

```mermaid
flowchart TD
  UI[Static browser workspace] --> FN[Stateless Vercel Node function]
  FN --> GH[GitHub REST read-only API]
  FN --> AUTH[Signed owner session and sample proof]
  FN --> AI[OpenAI Responses API]
  UI --> P[Browser checklist progress]
```

- `public/`: responsive HTML/CSS/JavaScript frontend.
- `api/workspace.js`: Web Standard Vercel function; no persistent server listener or process-local project map.
- `lib/workspace.mjs`: action routing, request validation, access control and error mapping.
- `lib/security.mjs`: constant-time credential comparison, expiring signed HttpOnly SameSite cookies and session-bound sample signatures.
- `core.mjs`: bounded read-only import, redaction, technology detection, questions, demo and AI client.
- `lib/intelligence.mjs`: heuristic source analysis, guided tours, lexical context retrieval.
- `server.mjs`: localhost development adapter using the same API handler.

Source samples remain in browser memory during the study session and are submitted back to the same server when requesting context or tutoring. The server checks the signed sample and owner session on each request; no database or shared process memory is required. Logout clears the browser sample and session cookie. Signed session tokens cannot be centrally revoked individually; password rotation invalidates all sessions for that deployment.

## Safety and limitations

- The importer never executes repository code or writes to GitHub. It reads from a fixed GitHub API host and refuses redirects.
- Only the owner session can initiate GitHub imports or AI requests using server credentials. Sessions expire after eight hours. Choose a high-entropy password; there is no distributed login or usage rate limiter in this version. Use deployment protection, provider limits, and a dedicated least-privilege token. Do not expose to untrusted multi-user traffic.
- At most 48 attempted eligible source files, 42 KB per file, 240,000 source characters in the sample, 40-second import deadline. Very large repositories can be sampled in focused subdirectories; they are **not** exhaustively indexed. GitHub tree truncation and rate limits are explicit. Only the returned tree is measured.
- Regex-based signals and relative-import resolution can miss aliases, multiline imports, dynamic routes, framework-specific mount prefixes or runtime behavior. This is not an AST parser, type checker, security audit, or complete execution graph.
- Known secret patterns are redacted on a best-effort basis; unknown secrets or personal data can remain. Review all selected excerpts before sharing. AI receives selected excerpts, repo metadata, selected focus, question and learner answer. It is instructed to cite only supplied source lines; citations are not guaranteed accurate. `store:false` is requested, not a promise of zero retention.
- The AI context is capped at ten excerpts and 32,000 numbered characters. No embeddings or full-repo RAG; the retrieval index is the current imported sample. Use scoped imports for missing files.
- No multi-user accounts, cloud progress sync, code execution, voice interviews, or official competency certification. Device-local progress can be cleared. Browser local storage may be unavailable.
- Vercel build configuration and function interface are verified against documentation; live GitHub/OpenAI credentials and actual Vercel deployment require external setup.

See [research and design decisions](docs/RESEARCH.md) for the comparable tools, official documentation and implementation tradeoffs.

## Suggested workflow

Import one project → identify the problem and stack → map the request path → inspect a file → explain it without AI → review feedback → mark your independent explanation → implement a small feature in the original repo and test it → reimport the new commit.
