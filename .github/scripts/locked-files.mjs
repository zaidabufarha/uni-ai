import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Keep in step with "Locked files" in CLAUDE.md and the deny list in .claude/settings.json.
const LOCKED = [
  /^(claude|spec)\.md$/i,
  /^\.claude\/settings\.json$/i,
  /(^|\/)(\.eslintrc[^/]*|eslint\.config\.[^/]+|tsconfig[^/]*\.json)$/i,
  /(^|\/)\.?(stryker|knip|jscpd|dependency-cruiser)[^/]*$/i,
];
const ROOT_CODE = /\.([cm]?[jt]sx?|sh|ps1|py|sql)$/i;
const ROOT_CONFIG = /^\.|\.config\.\w+$/;

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const list = (...args) => git(...args).split("\0").filter(Boolean);

const [head] = process.argv.slice(2);
if (!head) throw new Error("Usage: locked-files.mjs <head commit of the PR>, run from a checkout of main");
const mergeBase = git("merge-base", "HEAD", head).trim();

const topLevel = (commit) =>
  list("ls-tree", "-z", commit).map((entry) => {
    const [info, name] = entry.split("\t");
    // Mode 100 is a plain file. Folders, symlinks and submodules all count as folders.
    return { name, isFile: info.startsWith("100") };
  });

// The first word of each line in the folder listing in SPEC.md section 2.
const [, listing] = /^## 2\.[\s\S]*?^```\n([\s\S]*?)^```/m.exec(readFileSync("SPEC.md", "utf8"));
const known = new Set(listing.split("\n").map((line) => line.split(/\/?\s/)[0]));
for (const { name } of topLevel(mergeBase)) known.add(name);

const problems = [
  // --no-renames lists both ends of a move, so a locked file cannot be moved away unseen.
  ...list("diff", "--name-only", "--no-renames", "-z", mergeBase, head)
    .filter((file) => LOCKED.some((pattern) => pattern.test(file)))
    .map((file) => `Locked file changed: ${file}`),
  ...topLevel(head)
    .filter(({ name, isFile }) => !known.has(name) && (!isFile || (ROOT_CODE.test(name) && !ROOT_CONFIG.test(name))))
    .map(({ name }) => `Not in SPEC.md section 2: ${name}`),
];

for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exitCode = 1;
