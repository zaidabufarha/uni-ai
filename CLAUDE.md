# Rules for agents

University portal. `SPEC.md` says what to build. This file says how. If they conflict with what you think is best, they win. If they conflict with each other, stop and ask.

## Before you write

Read the task and the code it touches. List every place the change must reach: callers, tests, fixtures, config. That is the scope. Extra features are not.

## The ladder

Take the first option that fully works.

1. **Does it need to exist?** Skip anything `SPEC.md` or the task did not ask for, and say so in one line.
2. **Is it already in this codebase?** Use it the way the surrounding code does.
3. **Standard library or platform feature?** Use it, unless we have our own component for it.
4. **An installed dependency?** Use it. Never add a dependency for a few lines.
5. **Can it be one line a reader gets at a glance?** One line.
6. **Otherwise,** the minimum code that works.

Be lazy about the solution, never about the change: finish every caller, test and fixture it breaks.

The ladder never removes validation, permission checks, RLS, audit logging, confirmation cards, error handling, accessibility or tests. The structure in `SPEC.md` (`defineAction`, `queries/`, `rules/`) was asked for, so it is not an abstraction to cut.

A shortcut with a known limit gets a comment: `// shortcut: <limit>, <when to upgrade>`. TODO comments fail lint.

Ladder adapted from [Ponytail](https://github.com/DietrichGebert/ponytail) (MIT, DietrichGebert).

## Hard rules

- All writes go through `defineAction()` in `actions/`. All reads go through `queries/`.
- `rules/` is pure: no React, Next, database, clock or randomness. Pass `now` in.
- The user ID and role come from the session. Never from the model, a form or a URL.
- Lock order: students by ID, then sections by ID. Never the reverse.
- The assistant never reads submission files, file names, or text a student typed.
- Nothing academic is deleted. Void it or replace it.
- No `any`, no `!`, no `as` except `as const`.
- Style with theme tokens and `clsx`. No raw hex, no arbitrary values, no class strings built from templates.
- Comments explain why, in one line. Never what.

## Files you may not change without the project lead's approval

`CLAUDE.md`, `SPEC.md`, `examples/`, `.github/`, and every lint, TypeScript, Stryker, knip, jscpd, dependency-cruiser, Vitest, Playwright and PostCSS config, `pnpm-workspace.yaml`, and the `scripts` in `package.json`. New dependencies also need approval.

The `protected-files` CI job flags these changes. Never merge a PR, including your own. Only the project lead merges.

Never use `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `.skip` or `.only`. If a rule or an approved example looks wrong, stop and say why. Do not work around it.

## Done means

- [ ] Everything in the task works, including loading, empty and error states
- [ ] Every new action has a test for every role, including each denied one
- [ ] Every new table has RLS on, an audit trigger, and a test for both
- [ ] New rules have fast-check properties
- [ ] `pnpm check` passes
- [ ] For UI: you opened it at 1280px and 390px, and used it with a keyboard
- [ ] Your reply ends with what you skipped, what you did not check, and any risk

## Commands (created in phase 0)

| Command | Does |
|---|---|
| `pnpm db:start` / `pnpm db:reset` | Local Supabase in Docker / rebuild and seed |
| `pnpm dev` | Run the app |
| `pnpm check` | Everything CI runs on each push |
| `pnpm test:race` | 200 rounds of 50 students |
| `pnpm mutate` / `pnpm mutate:full` | Stryker, incremental / full |

Tests never call a real model and never touch a hosted database.
