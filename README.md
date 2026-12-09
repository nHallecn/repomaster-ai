# RepoMaster AI — v0.1

A local, read-only GitHub codebase study tool. Understand your projects, then practice explaining them as an engineer.

## Quick start

Requires Node.js 22+. No npm dependencies or install step.

```sh
npm start 
```

Open http://127.0.0.1:3030. Choose **Explore offline demo** or paste a GitHub repository URL. Internet access is required for real GitHub imports.

Optional: copy `.env.example` to `.env` (Windows PowerShell: `Copy-Item .env.example .env`). Add a fine-grained GitHub token with read-only Contents access to selected repositories to import private projects or increase API limits. Set `OPENAI_API_KEY` to enable AI tutoring; set `OPENAI_MODEL` to an available model if needed. API billing is separate from ChatGPT subscriptions. Restart the server after changing settings. Never commit `.env` or paste tokens into the browser.

## How it works

- The local Node HTTP server imports a GitHub tree at a pinned default-branch commit via GitHub's API. It never runs imported code or modifies GitHub.
- The scanner detects dependency declarations, scripts and simple source patterns. It does not parse a full AST or prove architecture or runtime behavior.
- The responsive browser UI supports technology mapping, numbered source exploration, repository-specific practice questions and optional AI tutoring: architecture, walkthrough, lessons, interview, debugging, Q&A and answer feedback.
- AI requests require explicit opt-in each time; the entire imported sample, not just the selected file, plus question/answer is sent to OpenAI. Redaction is best-effort, not comprehensive; review all files and only share code you are authorized to share. `store: false` is requested, but does not promise zero provider retention. For sensitive code, use offline mode.
- In-memory projects (maximum 8) are discarded on restart. This is a single-user localhost prototype, not a hosted multi-user application.

## Limits

At most 28 eligible files, 28 KB each, 95,000 source characters total. Excludes hidden files, common credential paths, lockfiles, symlinks and generated directories. Prioritizes manifests, README, entry points, routes and services. Large projects need a future retrieval/indexing layer. GitHub API rate limits apply; partial file failures and tree truncation are displayed. The scanner supports JS/TS patterns and some common dependencies; other source formats may be imported for AI explanation but have no dedicated parser. AI answers can be wrong; check source references. No saved progress, voice interview, dependency graph, code execution, or deployment in this version.

## Verification

```sh
npm test
```

Unit tests use mocked GitHub and AI APIs, not real credentials. A live integration test requires network access and credentials where appropriate.

## Suggested learning sequence

1. Import one project and identify its core problem and dependencies.
2. Trace a user action from UI to backend to database and response. Verify each step in source.
3. Explain a selected file without help, then compare with tutoring feedback.
4. Practice interview questions. Implement a small change yourself in your original repository and test it locally.
5. Return after a change and re-import to study the new commit.
