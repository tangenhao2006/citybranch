# AGENTS.md

## Skill Usage

Automatically invoke the appropriate installed skills based on the task:

- Use `$tdd` for new core features, business logic changes, and functional bug fixes.
- Use `$frontend-design` for significant UI changes and new interfaces.
- Use `$webapp-testing` after changes affecting critical user flows.
- Use `$web-design-guidelines` when reviewing UI/UX and accessibility.
- Do not invoke unnecessary skills for trivial changes.
- If a required skill is unavailable, report it and follow equivalent best practices.

## Development Rules

- Preserve existing functionality.
- Avoid unrelated code changes.
- Add regression tests for functional bugs.
- Run relevant tests before completing implementation.
- Maintain consistency across supported languages.
- Never silently ignore unsupported user instructions.

## Completion Requirements

Report:

- Changes implemented.
- Skills used.
- Tests performed and their results.
- Known limitations and unresolved issues.
