# Research and product decisions (2026-12-14)

This research compares the learning workflow, not visual design or proprietary implementations. RepoMaster AI is an original personal-learning interface.

| Reference | Observed approach | Application here |
| --- | --- | --- |
| [DeepWiki](https://deepwiki.com/) and [Cognition wiki documentation](https://knowledge.cognition.ai/articles/9182101864-wiki-export) | Repository-specific documentation and questions, indexed repositories | A source-linked project overview, separate architecture and question workflows, and lexical source retrieval. Full semantic indexing is not claimed. |
| [Microsoft CodeTour](https://github.com/microsoft/codetour) | Guided walkthroughs tied to source files and lines | Layer-ordered study steps with actual source links, learning objectives and completion checkboxes. |
| [GitHub Copilot: explore a codebase](https://docs.github.com/en/enterprise-cloud@latest/copilot/tutorials/explore-a-codebase) and [Copilot Chat references](https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/chat-with-copilot/chat-in-ide) | Repository context and inspectable source references | Selected file and relationship aware retrieval, source preview, pinned GitHub links and clickable in-sample citation references. |
| [GitHub Git trees](https://docs.github.com/en/rest/git/trees) and [REST API rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) | Recursive tree results can be truncated; unauthenticated requests have low quotas | Bound calls, surface truncation/partial failures, stop on denial/rate-limit, support focused import and optional least-privilege token. |

## Vercel architecture

- [Node.js runtime](https://vercel.com/docs/functions/runtimes/node-js): root API directory and Web Standard fetch handler.
- [Project configuration](https://vercel.com/docs/project-configuration/vercel-json): version-controlled static output, function duration and security headers.
- [Build configuration](https://vercel.com/docs/builds/configure-a-build): Other framework preset with explicit public output directory.
- [Function limits](https://vercel.com/docs/functions/limitations): request/response size and execution duration are bounded. This implementation limits application requests to 1 MB, upstream import to 40 seconds, and AI to 45 seconds inside the configured 60-second function.

We chose the existing no-dependency frontend and Vercel-native Node runtime rather than introducing Next.js merely for hosting. This preserves current behavior, avoids introducing untested runtime dependencies, and supports the target React/Next.js/Node repositories. A future React/TypeScript migration can be separately reviewed and tested; a UI framework is not required to host this design.

## Distinct learning goal

A repository assistant can answer questions but that is not proof of understanding. RepoMaster adds guided study, interview answers in the learner's own words, explicit source verification, and self-reported progress. It does not infer the author's personal contributions or certify expertise from AI output.

## Next expansion (not implemented here)

Persistent authenticated per-user repository indexing; AST extraction via appropriate language parsers; dependency-aware retrieval with embeddings; spaced repetition and structured AI scoring; automated safe sandboxed tests for exercises. These require additional data infrastructure, access boundaries and cost controls. Avoid claiming full repository coverage or multi-user security until those are implemented.
