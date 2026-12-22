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
- `*.query.ts` takes the current transaction. `*.read.ts` opens one with `withActor()`. `actions/` may import only the first kind, `app/` and `assistant/` only the second. From `db/`, a `*.query.ts` file may import only `db/generated/` and `db/schema.ts`.
- Import every `authorize` from an `*.authorize.ts` file in `actions/`. Never write one inline.
- `proxy.ts` may import `db/refresh-session.ts` and nothing else.
- `rules/` is pure: no React, Next, database, clock or randomness. Pass `now` in.
- The user ID and role come from the session. Never from the model, a form or a URL.
- Lock order: students by ID, then sections by ID. Never the reverse.
- The assistant never reads submission files, file names, or text a student typed.
- Nothing academic is deleted. Void it or replace it.
- No `any`, no `!`, no `as` except `as const`.
- Style with theme tokens and `clsx`. No raw hex, no arbitrary values, no class strings built from templates.
- Comments explain why, in one line. Never what.

## Locked files

`CLAUDE.md`, `SPEC.md`, `.claude/settings.json`, and the ESLint, TypeScript, dependency-cruiser, knip, jscpd and Stryker configs. The required `locked-files` CI job fails if a PR changes one, or adds a top-level folder or root code file that `SPEC.md` section 2 does not list. If one of them has to change, stop and ask.

## Protected files

`.github/`, the `scripts` in `package.json`, and the Vitest, Playwright, PostCSS and `pnpm-workspace.yaml` configs. You may change these. List each change and why in the PR. The `protected-files` CI job warns about them and is not required.

`examples/` needs the project lead's approval. So does any new package that `SPEC.md` does not name.

## Merging

You may merge your own PR, with a merge commit, once a fresh agent that did not write it has reviewed it against `SPEC.md` and this file, you have fixed every real problem, and the required checks are green.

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
| `pnpm db:types` | Regenerate the database types after a new migration |
| `pnpm setup:owner` | Create the owner. Works only when there is none |
| `pnpm dev` | Run the app |
| `pnpm check` | Everything CI runs on each push |
| `pnpm test:race` | 200 rounds of 50 students |
| `pnpm mutate` / `pnpm mutate:full` | Stryker, incremental / full |

Tests never call a real model and never touch a hosted database.
