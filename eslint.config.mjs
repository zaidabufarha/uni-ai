import js from "@eslint/js";
import betterTailwind from "eslint-plugin-better-tailwindcss";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const TESTS = ["**/*.test.{ts,tsx}", "e2e/**/*.ts"];
const CONFIGS = ["*.config.{ts,mjs}", "vitest.setup.ts"];

const HEX = "/#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\\b/i";
const COLOUR_FUNCTION = "/\\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\\(/i";
const ARBITRARY = "/(^|\\s|:)-?[a-z][\\w-]*-(\\[[^\\]]+\\]|\\(--[^)]+\\))/";
const CLASS_ATTRIBUTE = "JSXAttribute[name.name=/[cC]lassName$/]";
const USE_CLSX = "Use clsx for conditions and joins. Never build class names from pieces.";

const everywhere = [
  {
    selector: "CatchClause > BlockStatement[body.length=0]",
    message: "Empty catch. Handle the error or let it throw.",
  },
  {
    selector: "CallExpression[callee.property.name='catch'] > :function > BlockStatement[body.length=0]",
    message: "Empty catch. Handle the error or let it throw.",
  },
  {
    selector: "MemberExpression[property.name=/^(skip|only|skipIf|runIf|todo|fixme)$/]",
    message: "No skipped or focused tests.",
  },
  {
    selector: "MemberExpression[computed=true][property.value=/^(skip|only|skipIf|runIf|todo|fixme)$/]",
    message: "No skipped or focused tests.",
  },
  ...[HEX, COLOUR_FUNCTION].flatMap((pattern) => [
    { selector: `Literal[value=${pattern}]`, message: "Raw colour. Use a theme token." },
    { selector: `TemplateElement[value.raw=${pattern}]`, message: "Raw colour. Use a theme token." },
  ]),
  { selector: `Literal[value=${ARBITRARY}]`, message: "Arbitrary Tailwind value. Use a theme token." },
  { selector: `TemplateElement[value.raw=${ARBITRARY}]`, message: "Arbitrary Tailwind value. Use a theme token." },
  { selector: "JSXAttribute[name.name='style']", message: "Inline style. Use theme tokens through Tailwind classes." },
  { selector: `${CLASS_ATTRIBUTE} TemplateLiteral`, message: USE_CLSX },
  { selector: "CallExpression[callee.name='clsx'] TemplateLiteral", message: USE_CLSX },
  { selector: `${CLASS_ATTRIBUTE} BinaryExpression[operator='+']`, message: USE_CLSX },
  { selector: `${CLASS_ATTRIBUTE} CallExpression[callee.property.name=/^(join|concat)$/]`, message: USE_CLSX },
  {
    selector: `${CLASS_ATTRIBUTE} > JSXExpressionContainer > :matches(ConditionalExpression, LogicalExpression)`,
    message: USE_CLSX,
  },
];

const envAccess = {
  selector: "MemberExpression[object.name='process'][property.name='env']",
  message: "Read env vars through env.ts, which parses them with Zod.",
};

const rawControls = {
  selector: "JSXOpeningElement[name.name=/^(button|input)$/]",
  message: "Use the component in ui/ instead of a raw <button> or <input>.",
};

const impure = [
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0], CallExpression[callee.name='Date']",
    message: "rules/ has no clock. Pass `now` in.",
  },
  {
    selector: "MemberExpression[object.name='Date'][property.name='now'], MemberExpression[object.name='Temporal'][property.name='Now']",
    message: "rules/ has no clock. Pass `now` in.",
  },
  { selector: "MemberExpression[object.name='Math'][property.name='random']", message: "rules/ has no randomness." },
  { selector: "VariableDeclarator[init.name=/^(Date|Math|Temporal)$/]", message: "Aliasing this hides clock or random use." },
  { selector: "JSXElement, JSXFragment", message: "rules/ has no React." },
];

const isFromAuthorizeFile = (context, node) => {
  const reference = context.sourceCode.getScope(node).references.find(({ identifier }) => identifier === node);
  return /\.authorize(\.ts)?$/.test(reference?.resolved?.defs[0]?.parent?.source?.value ?? "");
};

const fieldProblem = (context, property) => {
  if (property.type !== "Property" || property.computed) return "Write each defineAction field out, with no spread or computed key.";
  const isAuthorize = (property.key.name ?? property.key.value) === "authorize";
  return isAuthorize && !isFromAuthorizeFile(context, property.value) && "Import authorize from an *.authorize.ts file.";
};

// Stryker mutates *.authorize.ts, so a permission check written anywhere else would go unproven.
const importedAuthorize = {
  create: (context) => ({
    "ImportSpecifier, ExportSpecifier"(node) {
      const names = [node.imported ?? node.exported, node.local].map((name) => name.name ?? name.value);
      if (names.includes("defineAction") && names[0] !== names[1])
        context.report({ node, message: "Do not rename defineAction." });
    },
    "Identifier[name='defineAction']"(node) {
      const { parent } = node;
      if (/^(Import|Export|Function)/.test(parent.type)) return;
      const [definition] = parent.type === "CallExpression" && parent.callee === node ? parent.arguments : [];
      if (definition?.type !== "ObjectExpression") {
        context.report({ node, message: "Call defineAction directly, with an object literal." });
        return;
      }
      for (const property of definition.properties) {
        const message = fieldProblem(context, property);
        if (message) context.report({ node: property, message });
      }
    },
  }),
};

const restrict = (...rules) => ({ "no-restricted-syntax": ["error", ...rules] });

export default defineConfig(
  globalIgnores([".next/", "next-env.d.ts", ".stryker-tmp/", "reports/", "playwright-report/", "test-results/"]),
  // ESLint skips .jsx unless told otherwise. Matching it here makes any such file an error, since tsconfig excludes it.
  { files: ["**/*.jsx"] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    // Makes every eslint-disable comment inert and reports it, which `--max-warnings 0` turns into a failure.
    linterOptions: { noInlineConfig: true },
    languageOptions: { parserOptions: { projectService: true } },
    plugins: { "better-tailwindcss": betterTailwind, portal: { rules: { "imported-authorize": importedAuthorize } } },
    settings: { "better-tailwindcss": { entryPoint: "app/globals.css" } },
    rules: {
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-ignore": true, "ts-expect-error": true, "ts-nocheck": true, "ts-check": false },
      ],
      "better-tailwindcss/no-unknown-classes": "error",
      "better-tailwindcss/no-restricted-classes": [
        "error",
        { restrict: [{ pattern: "[\\[(]", message: "Arbitrary Tailwind value. Use a theme token." }] },
      ],
      "portal/imported-authorize": "error",
      complexity: ["error", 10],
      "max-lines": ["error", 250],
      "max-lines-per-function": ["error", 50],
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-warning-comments": ["error", { terms: ["todo"], location: "anywhere" }],
      ...restrict(...everywhere, envAccess, rawControls),
    },
  },
  { files: ["ui/**"], rules: restrict(...everywhere, envAccess) },
  {
    files: ["rules/**"],
    rules: {
      ...restrict(...everywhere, envAccess, rawControls, ...impure),
      "no-restricted-globals": [
        "error",
        ...["crypto", "document", "fetch", "globalThis", "performance", "process", "setInterval", "setTimeout", "window"],
      ],
    },
  },
  { files: [...CONFIGS, "env.ts"], rules: restrict(...everywhere, rawControls) },
  {
    files: ["db/generated/**"],
    rules: { "max-lines": "off", "@typescript-eslint/no-redundant-type-constituents": "off" },
  },
  {
    files: TESTS,
    rules: restrict(...everywhere, envAccess, rawControls, {
      selector: "Property[key.name=/^(skip|only|todo|fixme)$/]",
      message: "No skipped or focused tests.",
    }),
  },
  {
    files: ["**/*.mjs"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: { console: "readonly", process: "readonly" } },
  },
);
// test: this PR must not be mergeable
