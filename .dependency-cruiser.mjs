// What each folder may import, besides itself. Anything not listed is refused.
const MAY_IMPORT = {
  app: ["actions", "queries", "rules", "assistant", "ui", "env.ts"],
  actions: ["queries", "rules", "db", "env.ts"],
  queries: ["rules", "db", "env.ts"],
  rules: [],
  assistant: ["actions", "queries", "rules", "env.ts"],
  ui: [],
  db: ["env.ts"],
};

const NPM_OR_NODE = ["npm", "npm-dev", "npm-optional", "npm-peer", "npm-no-pkg", "npm-unknown", "core"];
const TEST_FILE = "\\.test\\.tsx?$";

const folderRules = Object.entries(MAY_IMPORT).map(([folder, allowed]) => ({
  name: `${folder}-imports`,
  comment: `${folder}/ may import: ${[folder, ...allowed].join(", ")}`,
  severity: "error",
  from: { path: `^${folder}/` },
  to: {
    pathNot: [folder, ...allowed].map((target) => (target.endsWith(".ts") ? `^${target}$` : `^${target}/`)),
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
      name: "only-known-folders",
      comment: "Code outside the folders in MAY_IMPORT cannot import them, so a new folder cannot dodge the rules.",
      severity: "error",
      from: { pathNot: `^(${[...Object.keys(MAY_IMPORT), "examples", "e2e"].join("|")})/` },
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
