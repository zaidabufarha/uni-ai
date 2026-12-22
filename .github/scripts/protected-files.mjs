import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Keep in step with "Files you may not change" in CLAUDE.md.
const PROTECTED = [
  /^(CLAUDE|SPEC)\.md$/,
  /^(examples|\.github)\//,
  /(^|\/)(\.eslintrc|eslint\.config\.|tsconfig[^/]*\.json$)/,
  /(^|\/)\.?(stryker|knip|jscpd|dependency-cruiser)[^/]*$/,
  /(^|\/)(vitest\.(config|setup)|playwright\.config|postcss\.config)\.[^/]+$/,
  /^pnpm-workspace\.yaml$/,
];

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const dependencies = (manifest) => {
  const { dependencies, devDependencies, optionalDependencies, peerDependencies } = manifest;
  return Object.keys({ ...dependencies, ...devDependencies, ...optionalDependencies, ...peerDependencies });
};

const [base] = process.argv.slice(2);
if (!base) throw new Error("Usage: protected-files.mjs <base commit>");
const mergeBase = git("merge-base", base, "HEAD").trim();

// --no-renames lists both ends of a move, so a protected file cannot be moved away unseen.
const changed = git("diff", "--name-only", "--no-renames", "-z", mergeBase, "HEAD").split("\0").filter(Boolean);
const files = changed.filter((file) => PROTECTED.some((pattern) => pattern.test(file)));

const hadPackageJson = git("ls-tree", "--name-only", mergeBase, "package.json").trim() !== "";
const before = hadPackageJson ? JSON.parse(git("show", `${mergeBase}:package.json`)) : {};
const after = JSON.parse(readFileSync("package.json", "utf8"));

const known = new Set(dependencies(before));
const added = dependencies(after).filter((name) => !known.has(name));
const scripts = Object.keys({ ...before.scripts, ...after.scripts }).filter(
  (name) => before.scripts?.[name] !== after.scripts?.[name],
);

for (const file of files) console.error(`Protected file changed: ${file}`);
for (const name of added) console.error(`New dependency: ${name}`);
for (const name of scripts) console.error(`package.json script changed: ${name}`);
if (files.length + added.length + scripts.length > 0) {
  console.error("These need the project lead's approval. See CLAUDE.md.");
  process.exitCode = 1;
}
