const QUERY_FILE = "queries/.+\\.query\\.ts$";
const READ_FILE = "queries/.+\\.read\\.ts$";
const ENV = "env\\.ts$";

// What each folder may import, besides itself. Anything not listed is refused.
const MAY_IMPORT = {
  app: ["actions/", READ_FILE, "rules/", "assistant/", "ui/", ENV],
  actions: [QUERY_FILE, "rules/", "db/", ENV],
  queries: ["rules/", "db/", ENV],
  rules: [],
  // proposals.ts holds `propose` without `run`, so the assistant has no path to a write.
  assistant: ["actions/proposals\\.ts$", READ_FILE, "rules/", ENV],
  ui: [],
  db: [ENV],
};

const NPM_OR_NODE = ["npm", "npm-dev", "npm-optional", "npm-peer", "npm-no-pkg", "npm-unknown", "core"];
const TEST_FILE = "\\.test\\.tsx?$";

const folderRules = Object.entries(MAY_IMPORT).map(([folder, allowed]) => ({
  name: `${folder}-imports`,
  comment: `${folder}/ may import: ${[`${folder}/`, ...allowed].join(", ")}`,
  severity: "error",
  from: { path: `^${folder}/` },
  to: {
    pathNot: [`${folder}/`, ...allowed].map((target) => `^${target}`),
    dependencyTypesNot: NPM_OR_NODE,
  },
}));

export default {
  forbidden: [
    ...folderRules,
    { name: "no-cycles", severity: "error", from: {}, to: { circular: true } },
    {
      name: "rules-are-pure",
      comment: "rules/ uses no package and no Node module. Its tests may.",
      severity: "error",
      from: { path: "^rules/", pathNot: TEST_FILE },
      to: { dependencyTypes: NPM_OR_NODE },
    },
    {
      name: "database-driver-only-in-db",
      comment: "Only withActor() in db/ opens a connection.",
      severity: "error",
      from: { pathNot: "^db/" },
      to: { path: "(^|node_modules/)(pg|postgres|postgres\\.js|@supabase)(/|$)" },
    },
    {
      name: "queries-has-two-kinds-of-file",
      comment: "*.query.ts takes the current transaction. *.read.ts opens one with withActor().",
      severity: "error",
      from: {},
      to: { path: "^queries/", pathNot: [`^${QUERY_FILE}`, `^${READ_FILE}`] },
    },
    {
      name: "query-files-never-open-a-transaction",
      comment: "From db/ they may import types only, so no re-export can hand them withActor() or a connection.",
      severity: "error",
      from: { path: `^${QUERY_FILE}` },
      to: { path: ["^db/", `^${READ_FILE}`], pathNot: "^db/(generated/|schema\\.ts$)" },
    },
    {
      name: "authorize-files-live-in-actions",
      comment: "Stryker mutates only actions/**/*.authorize.ts.",
      severity: "error",
      from: {},
      to: { path: "\\.authorize\\.[^.]+$", pathNot: "^actions/.+\\.authorize\\.ts$" },
    },
    {
      name: "instrumentation-only-checks-startup",
      severity: "error",
      from: { path: "^instrumentation\\.ts$" },
      to: { pathNot: "^(db/|env\\.ts$)" },
    },
    {
      name: "proxy-only-refreshes-the-session",
      comment: "proxy.ts imports this one helper and nothing else, not even a package.",
      severity: "error",
      from: { path: "^proxy\\.ts$" },
      to: { pathNot: "^db/refresh-session\\.ts$" },
    },
    {
      name: "only-known-folders",
      comment: "Code outside the folders in MAY_IMPORT cannot import them, so a new folder cannot dodge the rules.",
      severity: "error",
      from: { pathNot: `^(${[...Object.keys(MAY_IMPORT), "examples", "e2e"].join("|")})/|^(proxy|instrumentation)\\.ts$` },
      to: { path: `^(${Object.keys(MAY_IMPORT).join("|")})/` },
    },
    {
      name: "examples-test-rules-only",
      severity: "error",
      from: { path: "^(examples|e2e)/" },
      to: { path: "^(app|actions|queries|assistant|ui|db)/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "^(\\.next|\\.stryker-tmp|reports|playwright-report|test-results)/" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "node", "default", "types"] },
  },
};
