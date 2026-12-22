# Aldermoor portal: spec

A university portal where a student can see what is blocking them and get it fixed, and an assistant can do anything the signed-in person can do. "Aldermoor" is a placeholder name.

**The assistant handles the paperwork. Humans do the teaching.**

Contents: 1 Principles · 2 Stack · 3 Accounts · 4 Permissions · 5 Data · 6 Actions · 7 Registration · 8 Rules engine · 9 Coursework · 10 Assistant · 11 Audit · 12 Interface · 13 Code quality · 14 Tests · 15 Phases · 16 Defaults

## 1. Principles

1. The UI and the assistant call the same actions, so neither can do something the other can't. Two exceptions: students submit work through the UI only, and the owner has no assistant.
2. Three independent checks on every request: the action's permission check, row-level security, and database constraints.
3. Code computes answers. The model only picks tools and explains results.
4. The portal works fully with the assistant switched off.
5. Fake data only. Real student data would need a legal and security review first.

**Out of scope:** messaging, social feeds, quizzes, attendance, plagiarism or AI-writing detection, payments, a native mobile app, single sign-on, public sign-up, AI grading.

## 2. Stack

| Part | Choice |
|---|---|
| App | Next.js App Router, React Server Components, strict TypeScript, pnpm |
| Hosting | Vercel, in the same region as the database |
| Database, auth, files | Supabase, added from the Vercel Marketplace |
| Queries | Kysely, with types generated from the database |
| Migrations | Plain SQL through the Supabase CLI |
| Styling | Tailwind and `clsx` |
| Assistant | Vercel AI SDK with a Google AI Studio key to start. The model is one config value |
| Second check | Gemini Decision 2, `google/gemini-decision-2` |
| Tests | Vitest, fast-check, Playwright, Stryker |

Use the latest stable versions when phase 0 starts, then pin them exactly. The AI SDK call for Decision 2 is `experimental_decide`, so keep it behind one function.

### How the app reaches the database

- The Supabase Data API is **off**. Otherwise a signed-in student could skip our actions and write to tables directly.
- The server connects as a role that cannot bypass RLS. The service key is used only for creating auth users and signing file links.
- One helper, `withActor()`, opens a transaction and sets the user ID, active role and source with transaction-local settings. Nothing else may open a connection.

```
app/        pages and layouts
actions/    every write
queries/    every read. *.query.ts takes the current transaction, *.read.ts opens one
rules/      pure functions
assistant/  tools, prompt, SQL guard, Decision 2
ui/         buttons, inputs, cards, dialogs
db/         generated types, withActor, sessions, setup scripts
examples/   approved worked examples
supabase/   Supabase config, migrations, seed
env.ts      every environment variable, parsed with Zod
proxy.ts    refreshes the session cookie, never a permission check
instrumentation.ts  refuses to start with an unsafe setting. May import db/ and env.ts
```

## 3. Accounts

- No sign-up, in the UI or in Supabase settings. Admins create users, one at a time or from a CSV.
- New accounts and password resets send a one-time link to the user's own email. Nobody sees or sets another person's password. Locally, links land in Supabase's test inbox.
- Admins can change the email of a student, TA or instructor. The old address is told right away, the change is logged, and password resets for that account are blocked for 24 hours. That gives the real person time to object before anyone could use the new address to get in. The owner can skip the wait. There is no wait for someone who has never signed in.
- Users are told when their password is reset, and can see when they last signed in. Sign-ins and resets are logged.
- Registrars, admins and the owner also need a code from an authenticator app.
- A person can hold several roles and picks one to act as. The assistant gets only that role's tools. The server checks the chosen role against the database on every request.
- There is no "sign in as" feature.

| Account | Can do | Used |
|---|---|---|
| **Owner**, exactly one | Everything, on any record, alone. The only one who can grant or revoke admin and registrar, or reset their sign-ins | Rarely |
| **Admin** | IT. Create, import, disable and reset student, TA and instructor accounts. No academic records | Daily |
| **Registrar** | Everything academic. No accounts | Daily |

- The owner is always active. The database allows exactly one and refuses to disable it.
- The owner has no assistant. That account is for rare, serious changes.
- Admins cannot change, disable or reset an account that holds admin, registrar or owner, including their own roles.

**First run.** `pnpm setup:owner` creates the owner, and works only when there is none. `pnpm recover:owner` moves ownership to a new email if access is lost. Both need the database owner's password, so they cannot be run from the portal.

**Seed accounts,** local only: `s1` to `s50`, `i1` to `i5`, `t1`, `r1`, `r2`, `a1`, `a2`, `owner`, all `@uni.example`. That domain is reserved and can never reach a real inbox. Seed accounts share a local password and skip the authenticator code.

### Demo mode

The public demo runs with `DEMO_MODE=true`. The database it uses holds fake data only.

- The sign-in page shows four buttons: Student, Instructor, Registrar, IT. Each signs the visitor in to a random account from a pool of 10 for that role, so visitors rarely collide. The server creates the session, so no password is exposed. The owner is never offered.
- No authenticator codes. Invites, resets, email changes, disabling accounts, role changes and file uploads are off, with a short note saying why. CSV import works up to the preview. Sample submissions are already there.
- `pg_cron` resets the data every hour, inside the database. A banner shows the time left. Pending actions and open edits are lost, and the page says so instead of erroring.
- Assistant usage is **not** reset. There is also a daily cap for the whole site, so visitors cannot drain the AI key. When it is reached, the assistant says so and everything else works.
- The app refuses to start in demo mode if any account is outside `@uni.example`.

## 4. Permissions

**The owner** can do everything below, on any record, and is left out of the table.

"Own" means their own record, or a section they are assigned to.

| | Student | TA | Instructor | Registrar | Admin |
|---|---|---|---|---|---|
| Catalog and seat counts | Read | Read | Read | Edit | Read |
| Registration and waitlist | Own | – | Add to own sections, can skip prerequisites | Any | – |
| Assignments | Read own | Read own | Edit own | Read | – |
| Submissions | Own | Read own | Read own | – | – |
| Assignment grades | Own, once released | Edit own | Edit own | Read | – |
| Deadline extensions | See own | – | Own sections | – | – |
| Announcements | Read own | Read own | Post to own | – | – |
| Submit final grades | – | – | Own sections, once | – | – |
| Past records | Read own | – | Propose a correction | Approve or edit | – |
| Holds, terms, degree rules | See own holds | – | – | Edit | – |
| Accounts and roles | – | – | – | – | Student, TA, instructor |
| Audit log | – | – | Own sections | Academic entries | Account entries |

- A registrar cannot change, or approve a change to, their own academic record.
- An instructor or TA cannot grade or add themselves.
- Every registrar override, and every owner change to an academic record, needs a written reason.
- Database constraints and the append-only audit log apply to the owner too.

**Accepted risk:** a stolen owner account can change anything. It is used rarely, needs an authenticator code, and leaves a log it cannot edit. A stolen admin account can disrupt student, TA and instructor accounts, but cannot reach transcripts through a registrar.

## 5. Data

Every table has RLS on, an audit trigger, and `created_at`. Nothing academic is deleted.

| Table | Holds |
|---|---|
| `people` | Name, email, active, last signed in, invite status, resets blocked until |
| `role_grants` | Person, role, granted by |
| `students` | Person, major. This is the row we lock |
| `credit_exceptions` | Student, term, new minimum or maximum, by whom, reason |
| `terms` | Type (fall, spring, summer), dates, registration windows, minimum and maximum credits, status |
| `courses`, `prerequisites` | Catalog, and "needs X with at least grade Y" |
| `sections`, `meetings` | Course, term, capacity, `seats_taken`; days, times, room |
| `section_staff` | Instructor or TA for a section |
| `seat_reservations` | Seats held for a group until a date |
| `enrollments` | Student, section, status, conditional on, prerequisite skipped by and why, final grade |
| `waitlist_entries` | Student, section, joined at, status, prerequisite skipped by and why |
| `holds` | Who, by whom, reason |
| `record_corrections` | Proposed change, proposer, decision, decided by |
| `degree_rules` | Requirements per major, as data |
| `assignments`, `extensions` | Weight, due date, late policy, file types; per-student due dates |
| `submissions` | Version, storage path, submitted at |
| `scores` | Score, rubric, feedback, released at |
| `announcements` | Section, text |
| `pending_actions` | Proposed assistant change waiting for a yes |
| `notices` | Short system messages for one person, such as "You were added to CS 301" |
| `calendar_tokens` | Secret for a private calendar link |
| `assistant_usage` | Messages per person per day |
| `audit_log` | See section 11 |

Constraints that hold even if the code is wrong:

- `seats_taken` between 0 and `capacity`
- One active enrollment per student and section, as a partial unique index
- One active waitlist entry per student and section
- Assignment weights in a section add up to at most 100
- A final grade cannot change once submitted, except through an approved correction or a registrar override

## 6. Actions

`defineAction()` requires all of these, and will not compile without them:

| Field | Meaning |
|---|---|
| `roles` | Who may call it. The owner is always included |
| `input` | Zod schema |
| `authorize` | Check against the specific record |
| `confirm` | Whether the assistant needs a yes. Always true for writes |
| `describe` | Builds the confirmation text from the validated data |
| `run` | The work, inside `withActor()` |

| Area | Actions |
|---|---|
| Student | `register`, `drop`, `swap`, `joinWaitlist`, `leaveWaitlist`, `submitAssignment` |
| Teaching | `addStudents`, `createAssignment`, `editAssignment`, `extendDeadline`, `saveScore`, `importGrades`, `releaseScores`, `submitFinalGrades`, `proposeCorrection`, `postAnnouncement` |
| Registrar | `editCatalog`, `editTerm`, `editSection`, `editDegreeRules`, `setHold`, `clearHold`, `setCreditException`, `overrideRegistration`, `editRecord`, `decideCorrection`, `moveStudents` |
| Admin | `createUser`, `importUsers`, `changeEmail`, `disableUser`, `grantRole`, `revokeRole`, `sendPasswordReset`. Limited to student, TA and instructor |
| Owner | All of the above, plus the same account actions for admins and registrars |

- `defineAction()` exposes `propose` and `run` separately. `assistant/` may only call `propose`. The only file it may import from `actions/` is `actions/proposals.ts`, whose types have no `run`.
- `queries/` has two kinds of file. `*.query.ts` takes the current transaction as an argument. `*.read.ts` opens one with `withActor()`. `actions/` may import only the first kind, `app/` and `assistant/` only the second. From `db/`, a `*.query.ts` file may import only types: `db/generated/` and `db/schema.ts`.
- `authorize` is always imported from an `*.authorize.ts` file in `actions/`, so mutation tests cover every permission check. An inline one fails lint.
- Expected failures come back as typed results, such as `section_full` or `missing_prereq`. They are not thrown.
- Bulk actions show every affected row before running and save all or nothing. Limit: 200 rows from the assistant.
- `submitAssignment` is UI only, because the assistant never touches student work.

### Importing users from a CSV

1. The assistant, or a column picker in the UI, matches the file's columns to name, email, role and major. Code does everything after that.
2. The preview shows every row: ready, already exists, or invalid with the reason. A role other than student, TA or instructor is invalid.
3. On confirm, all the `people` rows save in one transaction, or none do.
4. Sign-in accounts and invites are then created one by one, because Supabase Auth is outside that transaction. `invite status` tracks each one, and failures can be retried without making duplicates.

## 7. Registration

### Order of checks

Window open, no holds, not already enrolled, prerequisites, time conflict, maximum credits, seat (counting reserved seats and anyone eligible on the waitlist). `explainBlock` returns every failure, not just the first, and names who can fix each one.

### Taking a seat

One transaction per class:

1. Lock the student row. This stops someone using two tabs to beat the conflict and credit checks.
2. Lock the section row.
3. Run every check again under those locks.
4. `update sections set seats_taken = seats_taken + 1 where id = $1 and seats_taken < capacity`. No row updated means it is full.
5. Insert the enrollment and commit.

- **Several classes:** one transaction each, one after another. Keep the ones that work, offer the waitlist for the rest.
- **Swaps, and lecture plus lab:** one transaction, all or nothing.
- **More than one row to lock:** students by ID first, then sections by ID.

### Credit limits

| Term | Minimum | Maximum |
|---|---|---|
| Fall, spring | 12 | 18 |
| Summer | 3 | 9 |

- **Maximum:** blocks registration.
- **Minimum:** cannot block registration, since everyone starts at zero. While the window is open, being under it shows a warning. Once the window closes, a drop that would take someone below it is blocked.
- Dropping every summer class is allowed, because summer is optional.
- Anyone still under the minimum when the term starts, for any reason, is listed for the registrar.
- A registrar can set a different minimum or maximum for one student and term, with a reason.

### Instructor adds a student

`addStudents` enrolls students directly. The student does nothing.

- **Can skip:** prerequisites, with a reason, and the registration window.
- **Cannot skip:** holds, time conflicts, maximum credits and capacity. The result names what is in the way. A registrar can override holds, set a credit exception, and raise capacity.
- **Full section:** offers the waitlist, and the skipped prerequisite carries over.
- The student gets a notice, and can drop the class as usual.

### Conditional enrollment

A class in progress counts as a met prerequisite, and the enrollment is marked conditional on it.

- Final grade meets the prerequisite's minimum: the condition clears.
- Below the minimum, before the term starts: the enrollment is dropped and the seat goes to the waitlist.
- Below the minimum after the term starts, or no grade by then: keep the seat and flag it to the instructor.

### Waitlist

- Order: students who need the class to graduate this academic year, then first come, first served.
- While anyone eligible is waiting, a freed seat goes to them. Direct registration is refused and offers the waitlist.
- Promotion is its own transaction. Pick a candidate without a lock, lock that student, lock the section, check everything again. If they no longer qualify, skip them and record why.
- It runs after every drop, capacity change and conditional failure. A daily job catches anything missed.
- Students see their position and how many people ahead of them need it to graduate.

### Windows and reserved seats

Windows open by credits earned. Reserved seats count as taken for everyone outside the group until the release date.

### Corrections to past records

The instructor proposes a change for a section they taught. A registrar approves or denies it. If the instructor is gone, the student asks the registrar, who can edit the record with a reason.

## 8. Rules engine

Pure functions in `rules/`. The UI and the assistant both use them.

| Function | Answers |
|---|---|
| `auditDegree` | What do I have left? Also what-if majors and dropped classes |
| `projectGpa` | What would my average be if...? |
| `solveForGpa` | What do I need to reach X? |
| `solveForFinal` | What do I need on the final? |
| `suggestCourses` | What should I take? Remaining requirements first, then classes that unlock the most |
| `buildSchedules` | Which combinations fit? Returns the best 3, with the reasons |
| `explainBlock` | Why can't I register, and who can fix it? |

Degree rules are data: all of a list, N of a list, N credits from a group, at most N at a level, and a minimum grade. A course counts toward one requirement unless a rule says it may be shared. Seed three fictional majors: Computer Science, Statistics and Business.

`buildSchedules` has a limit on combinations tried, and says so if it hits it.

### Worked examples

These become tests in `examples/`. **The project lead approves them before phase 1 is built.**

| # | Given | Expect |
|---|---|---|
| 1 | A in 3 credits, B+ in 4, B in 3 | GPA 34.2 / 10 = **3.42** |
| 2 | Example 1, plus a B in 3 credits | 43.2 / 13 = **3.32** |
| 3 | Example 1, 5 credits left, target 3.5 | Needs a **3.66** average |
| 4 | Example 1, 5 credits left, target 3.9 | **Impossible**: needs 4.86 |
| 5 | Assignments 40% at 85, midterm 25% at 78, final 35%, target 80 | Needs **75.8** on the final, rounded up |
| 6 | Score 90, 10% of the score lost per started day, 25 hours late | 2 days, so **72** |
| 7 | One class ends 11:00, another starts 11:00 | **No conflict** |
| 8 | "2 of STAT 210, MATH 221, CS 330, CS 340, CS 350, at most one at 200 level", has STAT 210 and MATH 221 | Only one counts. **1 left**, at 300 level |
| 9 | CS 340 is in both the core and an elective list | Counts **once**, in the core |
| 10 | CS 301 needs CS 201, student is taking CS 201 now | Registers, **conditional** |
| 11 | CS 301 needs CS 201, no record of it | **Blocked**. Names the section's instructor and the registrar |
| 12 | Same as 11, instructor adds them, skipping the prerequisite | **Enrolled**, with the instructor and reason recorded |
| 13 | D in CS 201, CS 301 sets no minimum | **Registers**, and CS 201's credits count |
| 14 | D in CS 201, a course needs at least C in it | **Blocked**: "You got a D in CS 201, and this needs a C" |
| 15 | 3-credit class: C the first time, B on the retake | B counts. **3.0** over 3 credits, not 6 |
| 16 | 3-credit class: B the first time, D on the retake | **B still counts** |
| 17 | Fall, window closed, 12 credits, drops a 3-credit class | **Blocked**: goes below 12. Names the registrar |
| 18 | Same as 17, with an exception to 9 | **Dropped** |

## 9. Coursework

- **Files** sit in a private bucket. Links are signed and expire in 5 minutes. Limits: 25 MB, and only the types the assignment allows. Every resubmission is kept.
- **Deadlines** use server time. An extension updates the student's homepage and calendar feed.
- **Late policy** is set per assignment and applied by code.
- **Grading screen:** the submission on the left, rubric, score and feedback on the right, and a key for the next student.
- **Scores are drafts until released.** Release is for the whole class at once.
- **Final grades** are calculated from weights, reviewed, then submitted once and locked. Submitting settles conditional enrollments.
- **CSV import:** match columns, check against the roster, then show matched, not found and invalid rows. All or nothing.
- **Calendar feed:** a private link with class times and due dates. The student can replace it at any time.

## 10. Assistant

### What it can see

Anything the active role can see, except: submission files, file names, text a student typed with a submission, assignment instructions and announcements. Those columns are missing from its views and no tool returns them. It never suggests a score. It can turn an instructor's own notes into feedback.

### Making a change

1. The model calls an action's tool. **This only creates a `pending_actions` row.** The model has no way to run a write.
2. Decision 2 sees what the user typed and the proposed action, never file contents. It can block or add a warning. It can never approve.
3. The panel shows a card built by `describe`, such as "Change grade: Jimmy Park (s1), Assignment 3, 62 → 78". Any text from the model sits apart and is labelled as the assistant's.
4. The user clicks confirm. The server runs the saved data, not anything the browser or model sends back.
5. A pending action works once, for that person and role, and expires after 10 minutes. If the underlying record changed, it is void and they are asked again.

If Decision 2 is down, the card still appears and says the extra check didn't run.

### Custom questions

When no tool fits, the model may write a read-only query. No approval is needed. The answer shows a plain description and a "View SQL" toggle.

- Runs as `ai_reader`, in a read-only transaction, with RLS applying to the signed-in user
- Approved views only, created with `security_invoker` so RLS still applies
- Parsed with a real Postgres parser. One `SELECT`, with an allowlist of functions. **`set_config` and everything not on the list is refused**, because changing the session's user ID would defeat RLS
- 3 second limit, 200 rows, and the model is told when results were cut off
- One Decision 2 call checks request against SQL, and SQL against description. If it is down, the query still runs and the answer says it wasn't checked
- At most 2 retries

Custom write SQL is never allowed. Unmet requests are logged, to show which action to build next.

### Limits

50 messages a day per person, a daily cap for the whole site, and 8 tool steps per message. Keys live in environment variables, never with `NEXT_PUBLIC_`. On free model tiers, prompts may be used by the provider, which is one more reason for fake data.

## 11. Audit log

- Postgres triggers record every insert, update and delete: who, active role, source (`ui`, `assistant`, `system`, `setup`), action, reason, before, after, time.
- A write with no actor set is rejected. Migrations use a separate, labelled path.
- The app can add entries but not change or remove them.
- Triggers do not see reads, so `queries/` logs opening someone else's transcript or submission, and every custom query.
- Triggers do logging, plus the section 5 constraints that a plain constraint can't express. All other rules stay in code.

## 12. Interface

**Look:** Oxblood. The reference is `design/oxblood-home.html`.

| Token | Value | Use |
|---|---|---|
| `oxblood` | `#4b0d1b` | Header, solid cards |
| `ink` | `#2d0911` | Text |
| `blush` | `#f6e6e3` | Page |
| `petal` | `#fbeeeb` | Text on oxblood, fields |
| `rose` | `#eda79f` | Ask button, outlines on oxblood |
| `garnet` | `#9c1c33` | Urgent dates |
| `line` | `#d9b5b1` | Rules |

Headings are Bodoni Moda, everything else is Instrument Sans, both self-hosted through `next/font`. The archways appear on the homepage and sign-in only. Every other page gets a slim oxblood bar.

**Assistant panel**

- "Ask" is a solid rose button at the far right of the menu, apart from the text links. Cmd+K or Ctrl+K also opens it.
- It slides in from the right, 420px wide, and the page shrinks to fit. On phones it fills the screen.
- It stays open between pages and knows which page you are on.
- Proposed classes show on the calendar as outlines, then fill in when confirmed.

**Pages**

| Role | Pages |
|---|---|
| Student | Home, Courses, Plan, Record, Section |
| Instructor and TA | Home, Section (roster, assignments, grades), Grading |
| Registrar | Home (corrections waiting), Catalog, Student record, Overrides, Audit |
| Admin | Users, Import, Audit |
| Owner | Every page above, plus Roles |

The student homepage shows the next class, what is due with its weight, anything blocking them, and degree progress.

**Quality bar**

- Course search filters in the browser as you type. Seat counts are always live.
- Largest Contentful Paint under 1.5 s on the homepage, on a normal connection
- Undo where a true reverse exists. Undoing a drop works only if the seat is still free, and says so.
- WCAG 2.2 AA, full keyboard use, reduced motion respected

## 13. Code quality

Every rule here fails CI. All of it is set up before any feature code. `main` accepts changes only through a PR with passing checks. An agent may merge its own PR, with a merge commit, once a fresh agent that did not write it has reviewed it against this file and `CLAUDE.md`, every real problem is fixed, and the required checks are green.

| Area | Rule |
|---|---|
| Types | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`; typescript-eslint's strict type-checked set; no `any`, `!`, or `as` except `as const` |
| Boundaries | Zod on forms, tool calls, CSVs and env vars. dependency-cruiser enforces section 2's folders and bans cycles. `proxy.ts` may import one session helper from `db/` and nothing else |
| Size | Files 250 lines, functions 50, complexity 10. Generated files and migrations are exempt |
| Dead or copied code | knip and jscpd. Generated types and migrations are exempt |
| Errors | No floating promises, empty catches, `console.log` or TODO comments |
| Styling | Theme tokens only, no arbitrary values, `clsx` for conditions, no raw `<button>` or `<input>` outside `ui/` |
| Suppressions | No `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `.skip` or `.only` |
| Locked files | Listed in `CLAUDE.md`. A required CI job called `locked-files` fails when a PR changes one, or adds a top-level folder or root code file that section 2 does not list. It always runs the version on `main` |
| Protected files | Listed in `CLAUDE.md`. A CI job called `protected-files` warns when a PR changes one. It is not a required check: the PR lists each change and why |

## 14. Tests

| When | What runs |
|---|---|
| Every push | Types, lint, unit, fast-check, RLS, 200 × 50 race, Playwright with accessibility checks |
| Push touching `rules/`, `actions/` permission code, or their tests | Plus incremental Stryker, with its results file cached |
| End of phases 1 and 2, and when finished | Full Stryker, 90% or better |
| By hand | About 20 real assistant prompts, including attacks |

Everything runs on local Supabase. Models are faked. Stryker runs use 50 fast-check cases instead of 1,000.

**Properties**

- No schedule contains a conflict
- No course counts twice unless a rule allows it
- `projectGpa` agrees with `solveForGpa`
- After any mix of registers, drops, swaps and waitlist joins: nobody is over capacity or in two places at once, `seats_taken` equals active enrollments, and nothing is stuck

**Races**

- 200 rounds of 50 students for the last seat. One winner each, 49 clean refusals
- One student, two tabs, two overlapping classes. One succeeds
- Two students swapping in opposite directions. No deadlock
- One transaction held open before commit while another goes for the same seat
- The race test must fail against a check-then-write version, to prove it works

**Security**

- Every action and every table, as every role, including no role
- Data API requests are refused
- Custom SQL attacks: `set_config`, stacked statements, writes inside `WITH`, system catalogs, unapproved functions
- Confirming someone else's pending action, twice, after expiry, or after the record changed

## 15. Phases

Each phase merges before the next starts. Tasks inside a phase can run in parallel where marked ∥.

**Phase 0: Foundation**
1. Repo, tooling, CI, protected files, `pnpm check`
2. Schema, constraints, generated types
3. RLS, `withActor()`, audit triggers
4. Roles, sign-in, `setup:owner`, seed data
5. `defineAction()` and the every-role test harness

*Done when:* every table passes RLS and audit tests, and a deliberately bad PR fails CI.

**Phase 1: Rules engine**
1. ∥ GPA and final-grade math
2. ∥ Prerequisites and `explainBlock`
3. ∥ `auditDegree` and `suggestCourses`
4. ∥ `buildSchedules`

*Done when:* approved examples and properties pass, and full Stryker is at 90%.

**Phase 2: Actions**
1. Register, drop, swap, with the race tests
2. Conditional enrollment, waitlist, reserved seats
3. ∥ Teaching actions and files
4. ∥ Registrar actions and corrections
5. ∥ Admin actions

*Done when:* every action passes every-role tests, races pass, and full Stryker is at 90%.

**Phase 3: Interface**
1. `ui/`, theme, layout, panel shell
2. ∥ Student pages
3. ∥ Instructor and TA pages
4. ∥ Registrar and admin pages
5. ∥ Assistant tools, confirmation cards, page context

*Done when:* the project lead has clicked through as every role.

**Phase 4: Assistant extras and attack**
1. Custom questions and the SQL guard
2. Decision 2
3. Attack tests, chaos run, accessibility pass, speed pass
4. Demo mode and the hourly reset
5. Deploy to Vercel and the hosted Supabase project

*Done when:* section 14 passes in full and the demo below works live.

**The demo:** a student is blocked from CS 301. The portal says why and who can fix it. Their instructor tells the assistant to add them, confirms the card, and the student is in.

## 16. Defaults

| Decision | Choice |
|---|---|
| Grade scale | 4.0, A to D with plus and minus, then F. No A+ or D- |
| Retakes | The best attempt counts, for the average and for prerequisites. Credits count once. Every attempt stays on the transcript |
| Lowest passing grade | D. It earns the credits and meets prerequisites, unless a course sets a higher minimum |
| Dropping a class | Allowed until the term's drop date, then registrar only |
| Late penalty | A percentage of the score, per started day |
| Assistant chat history | Kept while the tab is open, not stored |

**What the project lead supplies:** a GitHub repo, a Vercel account with Supabase added, a Google AI Studio key, and Decision 2 access. Keys go in environment variables, never in chat or the repo.
