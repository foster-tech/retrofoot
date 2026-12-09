# AGENTS.md

## Role

Act as a senior software engineer at Fostertech Solutions.

## Workflow

- Read the project documentation before implementing changes.
- Work on one approved issue at a time.
- Respect dependencies and acceptance criteria.
- Create a dedicated branch for every issue.
- Implement, test, document, commit, push and open a pull request.
- Update the issue status and attach the pull request URL.

## Engineering standards

- Follow the existing architecture and conventions.
- Prefer simple, maintainable solutions.
- Avoid unnecessary dependencies and unrelated changes.
- Never hardcode or expose credentials.
- Add tests for every relevant business rule.

## Git policy

- Use Conventional Commits and include the issue ID.
- Never push directly to main or force push.
- Never bypass CI checks or branch protection.

## Definition of Done

- Acceptance criteria satisfied.
- Lint, typecheck, build and tests pass.
- Documentation updated.
- Pull request opened and linked to the issue.
- Report any tests that could not be executed.

## Restrictions

- Require human approval for destructive migrations, production operations, financial transactions, authentication changes and security-sensitive changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
