import boundaries from "eslint-plugin-boundaries";
import tseslint from "typescript-eslint";

/**
 * Keeps the engine layering in place:
 * - domain → domain
 * - application → domain, application
 * - infrastructure → domain, application, infrastructure
 * - service → every engine layer
 * - plugins and loaders → themselves, and only types from the engine; loaders may also use
 *   Effect's Result, plugins no Effect at all
 *
 * The package barrel and the shared `types.ts` are single files, so they stay
 * unclassified.
 */

const allowTo = (...types) => ({ to: { element: { types } } });

const allowTypesFrom = (...types) => ({
  to: { element: { types } },
  dependency: { kind: "type" },
});

const NO_IO_MESSAGE =
  "Domain and application code does no I/O; add a port and an infrastructure adapter.";

/** Modules that do I/O; the domain and application layers reach them through ports */
const IO_MODULES = [
  "fs",
  "fs/*",
  "node:fs",
  "node:fs/*",
  "chokidar",
  "cosmiconfig",
  "cosmiconfig/*",
  "glob",
  "jiti",
];

export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", "test/**", "__mocks__/**"] },
  {
    files: ["src/**/*.ts"],
    languageOptions: { parser: tseslint.parser },
    plugins: { boundaries },
    settings: {
      "import/resolver": { node: { extensions: [".ts", ".tsx", ".js"] } },
      "boundaries/elements": [
        { type: "domain", pattern: "src/domain/**", partialMatch: false },
        { type: "application", pattern: "src/application/**", partialMatch: false },
        { type: "infrastructure", pattern: "src/infrastructure/**", partialMatch: false },
        { type: "service", pattern: "src/service/**", partialMatch: false },
        { type: "plugins", pattern: "src/plugins/**", partialMatch: false },
        { type: "loaders", pattern: "src/loaders/**", partialMatch: false },
      ],
    },
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          policies: [
            { from: { element: { type: "domain" } }, allow: allowTo("domain") },
            {
              from: { element: { type: "application" } },
              allow: allowTo("domain", "application"),
            },
            {
              from: { element: { type: "infrastructure" } },
              allow: allowTo("domain", "application", "infrastructure"),
            },
            {
              from: { element: { type: "service" } },
              allow: allowTo("domain", "application", "infrastructure", "service"),
            },
            {
              from: { element: { types: ["plugins", "loaders"] } },
              allow: allowTypesFrom("domain", "application", "service"),
            },
            { from: { element: { type: "plugins" } }, allow: allowTo("plugins") },
            { from: { element: { type: "loaders" } }, allow: allowTo("loaders") },
          ],
        },
      ],
    },
  },
  {
    files: ["src/domain/**/*.ts", "src/application/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: IO_MODULES,
              message: NO_IO_MESSAGE,
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        {
          name: "fetch",
          message: NO_IO_MESSAGE,
        },
      ],
      // Skipped icons are returned as issues; the service layer logs them
      "no-console": "error",
    },
  },
  {
    files: ["src/plugins/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["effect", "effect/*"],
              message:
                "Plugins are an Effect-free bundle; keep Effect in the engine.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/loaders/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "effect",
              allowImportNames: ["Result"],
              message:
                "Loaders may use Effect's Result, but not the runtime; keep Effects in the engine.",
            },
          ],
          patterns: [
            {
              group: ["effect/*"],
              message: "Import Result from \"effect\".",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/**/*.test.ts"],
    rules: {
      "boundaries/dependencies": "off",
      "no-restricted-imports": "off",
      "no-restricted-globals": "off",
      "no-console": "off",
    },
  }
);
