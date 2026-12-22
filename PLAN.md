# Plan: phases 1 to 4

`SPEC.md` says what to build. `CLAUDE.md` says how to write it. This file says what comes next, what to watch for, and why things are the way they are. If this file and `SPEC.md` disagree, `SPEC.md` wins: say so in the PR.

## 1. How to run this

You are the manager. You hand out work, check it and merge it.

**Starting or resuming**
1. Read `CLAUDE.md`, `SPEC.md`, this file and `PROGRESS.md`. Create `PROGRESS.md` if it is missing.
2. Check merged and open PRs. They are the truth if `PROGRESS.md` disagrees.
3. Confirm phase 0 is done: `pnpm check` passes on `main`, and `locked-files` is a required check. If not, finish that first.
4. Continue from the first unfinished task.

**Each task**
1. Give it to a fresh agent with: the task, the spec sections it needs, the traps below, and "read `CLAUDE.md` first".
2. It works on its own branch from the latest `main` and opens one PR.
3. A second fresh agent, which did not write it, reviews the PR against the spec and the traps. It must try to break it, not just read it.
4. Fix every real problem. If the two disagree, write a test that settles it.
5. Merge when the required checks are green, with a merge commit.
6. Update `PROGRESS.md`: done, guessed, left over. Add to `LOG.md` any real mistake a check caught.

**Parallel work.** Tasks marked ∥ can run at the same time, at most 3, each in its own git worktree. Give each its own local database or run database tests one at a time, because tests that share a database break each other. Never run two tasks that both add migrations.

**Never:** change a locked file, loosen a rule, delete or weaken a test, edit a merged migration, or change the ruleset, unless a task here says so.

**Packages.** You may add what `SPEC.md` names, plus one small CSV parser and one real Postgres SQL parser. Ask before anything else.

### When to stop for the project lead

| Stop | Why |
|---|---|
| Before phase 1 | They approve the worked examples. Starting this plan with "examples approved" counts |
| After phase 3 | They click through as every role |
| Before anything goes online | Accounts, keys and cost |
| Any time | The spec contradicts itself in a way that changes the design, or a locked file seems wrong |

When you stop, ask one clear question with your recommendation. Carry on with work that doesn't depend on the answer.

**After phases 0 and 2, and at the end,** run a whole-repo audit in a fresh agent. Use `/ponytail-audit` if it is installed. Tell it the folder structure, `defineAction()`, `withActor()`, RLS, the audit log and the tests are deliberate. Fix what is wrong or duplicated. Ignore taste.

## 2. Phase 1: rules engine

First, turn the approved worked examples into tests in `examples/`. Then add `examples/` to the `locked-files` job. Then build.

1. ∥ `projectGpa`, `solveForGpa`, `solveForFinal`
2. ∥ Prerequisites, credit limits and `explainBlock`
3. ∥ `auditDegree`, `suggestCourses`
4. ∥ `buildSchedules`

**Traps**
- **Rounding.** Do grade math in whole numbers, such as tenths of a point times credits, and round once at the end. Averages round to the nearest hundredth. "What do I need" answers round **up**, so nobody aims at a number that falls short.
- **Counting courses toward a degree is a matching problem.** When a course fits two requirements, taking the first fit can say someone has more left than they do. Find the assignment that leaves the least remaining, and prefer core on ties. Compare against brute force in fast-check on small cases.
- **Retakes** use the best attempt everywhere: average, prerequisites, credits. A projected retake replaces the old grade only if it is better.
- **Time.** Meetings are days and wall-clock times in one campus time zone. Touching is not overlapping. Compare term dates too, so two half-term classes can share a slot. Pass `now` in.
- **`explainBlock` returns every reason,** and its answer must match what registration does. Registration calls the same functions, never its own copy.
- **`buildSchedules` is deterministic:** same input, same three answers.
- Handle the empty cases: no grades yet, no remaining credits, nothing left to take.

*Done when:* examples and properties pass, and full Stryker is at 90% or better.

## 3. Phase 2: actions

1. `register`, `drop`, `swap`, with every race test in spec section 14
2. Conditional enrollment, waitlist, reserved seats, credit exceptions
3. ∥ Teaching actions and files
4. ∥ Registrar actions and corrections
5. ∥ Admin and owner actions

Tasks 1 and 2 are the heart of the project. Use the strongest model, keep the code plain, and have two reviewers instead of one.

**Traps**
- **Lock order is always students by ID, then sections by ID.** Bulk actions too. One exception creates a deadlock.
- **Every check runs again inside the locks.** A check before the lock is only for showing a nicer message.
- **Dropping frees a seat, and promoting someone is a separate transaction.** Dropping holds the student's lock, and promotion needs a different student's lock, so doing both at once breaks the lock order.
- **If the server dies between those two,** the seat must not be lost. The daily job promotes, and direct registration still sees the waitlist.
- **The deadline check** for an upload uses the server's time when the upload finishes, and reads the student's extension in the same transaction.
- **Submitting final grades** can affect hundreds of enrollments in other classes. Save and lock the grades first, then settle each student in their own transaction. It must be safe to run twice.
- **A swap that fails changes nothing.** Test it failing at every step.
- **Saving a score** checks the old value is what the user saw, so two graders don't silently overwrite each other.
- **Uploads.** The server decides the path and the time. Check size and real file type after upload, not from what the browser claims. Show file names as text only.
- **Creating people** crosses two systems. Follow spec section 6: rows first, sign-in accounts after, retry safely.
- **The 24-hour hold after an email change** covers "forgot password" too, not just resets sent by an admin.
- **Emails** go through Supabase's own sender. Don't add an email service.
- A person holding two roles can't use one to get around the other: a registrar who is also a student can't edit their own record.

*Done when:* every action passes every-role tests, the races pass 5 times in a row, and full Stryker on permission code is at 90% or better.

## 4. Phase 3: interface

1. `ui/`, theme, layout, sign-in, empty assistant panel
2. ∥ Student pages
3. ∥ Instructor and TA pages
4. ∥ Registrar, admin and owner pages
5. Assistant: tools, confirmation cards, page context

Finish task 1 before the rest, or every page invents its own buttons.

**Look.** `design/oxblood-home.html` is the reference for colour, type and spacing only. It is missing the "Ask" button at the top right, and its text about waiving a prerequisite is out of date. The archways are for the homepage and sign-in. It should feel calm and expensive: few boxes, generous space, one strong heading per page. No gradients, emoji, icon clutter or grids of identical cards.

**Traps**
- **Never share cached data between people.** Cache the catalog only. Anything about a person, and seat counts, is read fresh. Test it by signing in as two students in a row.
- **Hiding a button is not a permission.** The action refuses either way.
- **The panel keeps its chat between pages,** and clears it, with any pending cards, on role switch or sign-out.
- **Assistant text is untrusted.** Show it as text with basic formatting. No raw HTML and no images, because an image link can leak data to another site.
- **The confirm button sends only the pending action's ID.** The server loads the saved data and checks person, role, expiry, and that nothing changed.
- **The model never sees confirm as a tool.** Results of a confirmed action are added to the chat by the server.
- **Tests use a fake model.** It must cover a wrong tool, bad input, a very long answer and a dropped connection.
- **With no AI key set,** the Ask button explains itself and everything else works.
- Every page needs loading, empty, error and "not allowed" states.
- Screenshot every page at 1280px and 390px. A fresh agent reviews them for overlap, cut-off text and crowding.

*Done when:* accessibility checks pass, and the project lead has clicked through. Give them a one-page checklist: each role, what to try, what should happen.

## 5. Phase 4: assistant extras and finish

1. Custom questions and the SQL guard
2. Decision 2
3. Demo mode and the hourly reset
4. Attack tests, chaos run, accessibility and speed passes
5. README
6. **Stop.** Then deploy with the project lead

**Traps**
- **The SQL guard is an allowlist.** Parse the query, then allow only known node types, approved views and named functions. Refuse the rest, including `set_config`, `current_setting`, `pg_sleep`, `SET` and anything in the system catalogs. The guard sits inside the one function that runs these queries, so it can't be skipped.
- **Test the layers separately.** With the guard switched off in a test, RLS and the read-only role must still stop the attack.
- **Decision 2 can only block or warn.** Send it the user's words and the proposed action, nothing else. Keep thresholds in one config and tune them on the hand-run prompts. It is slow or down sometimes: use a short timeout, then follow the spec.
- **Its API is experimental.** Check the docs for which key and provider it needs, and tell the project lead if it costs money.
- **The hourly reset** skips `assistant_usage` and must not break someone's sign-in. Test a reset while a page is open and while a registration is running.
- **Count AI messages in one atomic update,** or many tabs can pass the limit together.
- **Demo sign-in works only when `DEMO_MODE` is on,** never offers the owner, and is rate limited.
- **Load numbers in the README must be ones you measured,** with where and how.

**README, in this order:** what it does in two sentences, a link to the demo, a short recording or screenshots, how changes are kept safe, the decisions in section 6, what went wrong and what caught it (from `LOG.md`), how AI was used, how to run it. Never claim something that wasn't tested. Leave the "how AI was used" part as a draft for the project lead to rewrite in their own words.

**Before deploying, give the project lead a checklist:** Vercel, Supabase and AI accounts, which keys go where, what each costs, and how to turn the demo off.

*Done when:* spec section 14 passes in full, and the CS 301 demo works on the live site.

## 6. Decisions already made

Don't reopen these. If one causes a real problem, stop and ask.

| Decision | Turned down | Why |
|---|---|---|
| The assistant uses the same actions as the UI | Letting it write SQL for changes | RLS limits which rows, not whether the change makes sense |
| Custom questions are read-only | Write queries approved by Decision 2 | A probability is not a permission |
| Changes need a click on a card built by code | Trusting the assistant's own description | The card can't drift from what is saved |
| The assistant never sees student work | AI summaries or grading help | Instructors should read student work. It also removes most prompt injection |
| Students just ask their instructor | Request queues, deadlines, escalation | People already do this, and the instructor has the permission |
| Instructors add students directly | Separate prerequisite waivers | Same result with one step fewer |
| Past records need a registrar's yes | Instructors editing transcripts | One person shouldn't rewrite a transcript alone |
| One owner who can do anything | All-powerful admins, or two people approving | A daily IT account shouldn't reach transcripts, and approvals were clunky |
| Admins can change emails, with a 24-hour reset hold | Owner-only email changes | It's normal IT work. The hold stops account takeovers |
| One transaction per class | One big lock for all five | No deadlocks, and the classes that worked are kept |
| Classes in progress count as prerequisites | Waiting for grades | Otherwise it favours whoever's instructor grades first |
| Waitlist puts graduating students first | Pure first come, first served | Need is a fairer reason than speed |
| Best attempt counts on retakes | Latest attempt, or both | A retake should never hurt |
| D passes, everywhere | A minimum grade per prerequisite | A pass is a pass, and it's simpler |
| No late work without an extension | Losing a percentage per day | One clear rule, and the instructor can always extend |
| Drops end when registration closes | A later drop date with a credit check | Simpler. The registrar handles exceptions |
| Kysely | Prisma | Row locks and transaction settings are central here, and stay type-checked |
| Postgres triggers for the audit log | Logging in app code | An action can't forget to log |
| Everything local and free | Hosted test databases, 50k load tests | No surprise bills, and the big number proved little |

## 7. Guesses to confirm

Not discussed with the project lead. Use them, and list them at the phase 3 stop.

- One campus time zone, set in config. Default: `America/New_York`
- "Graduating this year" means `auditDegree` shows they could finish by the end of the academic year with the classes they are in and waiting for
- A failed upload check deletes the file and tells the student
- Notices appear on the homepage and can be dismissed
