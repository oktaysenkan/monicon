import path from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import * as vueCompiler from "vue/compiler-sfc";
import { compile as compileSvelte } from "svelte/compiler";
import { createOptimizer } from "@builder.io/qwik/optimizer";
import {
  captureConsole,
  createProject,
  fakeIconify,
  useFakeIconify,
} from "@monicon/test-utils";
import type { MoniconPluginFunction } from "../../src/plugins";
import { qwik, react, reactNative, svelte, vue } from "../../src/plugins";
import { generateFiles, iconsFor } from "./generate";

const fixtureSet = {
  prefix: "fixture",
  width: 24,
  height: 24,
  icons: {
    styled: {
      body: '<style>.cls-1{fill:#e30613;}</style><path class="cls-1" d="M0 0h24v24H0z"/>',
    },
    braces: { body: '<title>a {b} &amp; c ${d} `e`</title><path d="M0 0h1"/>' },
    "inline-style": {
      body: '<path style="fill:red;stroke:blue" d="M0 0h24v24H0z"/>',
    },
    empty: { body: "" },
  },
};

const iconNames = [
  "mdi:home",
  "lucide:heart",
  "logos:react",
  "fixture:styled",
  "fixture:braces",
  "fixture:inline-style",
  "fixture:empty",
];

const generate = async (plugin: MoniconPluginFunction) => {
  fakeIconify.addSet(fixtureSet);
  const icons = await iconsFor({ icons: iconNames });

  const output = captureConsole();
  const files = await generateFiles(plugin, icons);

  expect(output.warnings()).toBe("");
  expect(Object.keys(files)).toHaveLength(iconNames.length);

  return files;
};

/** Type-check generated TSX/JSX with the TypeScript compiler */
const typeCheck = async (
  files: Record<string, string>,
  declarations: string[] = [],
) => {
  const project = await createProject(files);

  const program = ts.createProgram(
    [
      ...Object.keys(files).map((file) => path.join(project.path, file)),
      ...declarations,
    ],
    {
      strict: true,
      noEmit: true,
      jsx: ts.JsxEmit.React,
      allowJs: true,
      esModuleInterop: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      types: [],
      paths: {
        react: [path.dirname(require.resolve("@types/react/package.json"))],
      },
    },
  );

  return ts
    .getPreEmitDiagnostics(program)
    .map(
      (d) =>
        `${d.file?.fileName}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`,
    );
};

describe("react plugin", () => {
  useFakeIconify();

  it("generates TSX components that type-check", async () => {
    const files = await generate(react({ outputPath: "out" }));

    expect(await typeCheck(files)).toEqual([]);
  });

  it("generates JSX components that parse", async () => {
    const files = await generate(react({ outputPath: "out", format: "jsx" }));

    expect(await typeCheck(files)).toEqual([]);
  });

  it("keeps text that contains braces", async () => {
    const files = await generate(react({ outputPath: "out" }));

    expect(files["out/fixture/braces.tsx"]).toContain('{"a {b} & c ${d} `e`"}');
  });

  it("spreads props on a self-closing <svg/>", async () => {
    const files = await generate(react({ outputPath: "out" }));

    expect(files["out/fixture/empty.tsx"]).toMatch(
      /<svg[^>]*\{\.\.\.props\}\s*\/>/,
    );
  });
});

describe("react native plugin", () => {
  useFakeIconify();

  it("generates TSX components that type-check", async () => {
    const files = await generate(reactNative({ outputPath: "out" }));

    expect(
      await typeCheck(files, [path.join(__dirname, "react-native-svg.d.ts")]),
    ).toEqual([]);
  });

  it("keeps backticks and ${ in the SVG markup", async () => {
    const files = await generate(reactNative({ outputPath: "out" }));

    const source = files["out/fixture/braces.tsx"];
    const xml = new Function(
      `return ${source.match(/const xml = (`[\s\S]*?`);/)![1]}`,
    )();
    expect(xml).toContain("<title>a {b} &amp; c ${d} `e`</title>");
  });
});

describe("vue plugin", () => {
  useFakeIconify();

  it.each(["ts", "js"] as const)(
    'generates components that compile (template: "%s")',
    async (template) => {
      const files = await generate(vue({ outputPath: "out", template }));

      for (const [file, source] of Object.entries(files)) {
        const { descriptor, errors } = vueCompiler.parse(source, {
          filename: file,
        });
        expect(errors).toEqual([]);

        const script = vueCompiler.compileScript(descriptor, { id: file });
        const compiled = vueCompiler.compileTemplate({
          source: descriptor.template!.content,
          filename: file,
          id: file,
          compilerOptions: { bindingMetadata: script.bindings },
        });

        expect(compiled.errors, file).toEqual([]);
      }
    },
  );

  it("renders <style> elements instead of dropping them", async () => {
    const files = await generate(vue({ outputPath: "out" }));

    const styled = vueCompiler.compileTemplate({
      source: vueCompiler.parse(files["out/fixture/styled.vue"]).descriptor
        .template!.content,
      filename: "styled.vue",
      id: "styled",
    });

    expect(styled.code).toContain('"style"');
    expect(styled.code).toContain(".cls-1{fill:#e30613;}");
  });
});

describe("svelte plugin", () => {
  useFakeIconify();

  it("generates components that compile", async () => {
    const files = await generate(svelte({ outputPath: "out" }));

    for (const [file, source] of Object.entries(files)) {
      const result = compileSvelte(source, {
        filename: file,
        generate: "server",
      });
      expect(result.js.code, file).toBeTruthy();
    }
  });

  it("keeps inline styles, text and CSS intact", async () => {
    const files = await generate(svelte({ outputPath: "out" }));

    const inlineStyle = files["out/fixture/inline-style.svelte"];
    expect(inlineStyle).toMatch(/style="fill: ?red; ?stroke: ?blue"/);
    expect(inlineStyle.trim().endsWith("</svg>")).toBe(true);

    const braces = compileSvelte(files["out/fixture/braces.svelte"], {
      filename: "braces.svelte",
      generate: "server",
    });
    expect(braces.js.code).toContain(
      "<title>a {b} &amp; c \\${d} \\`e\\`</title>",
    );
    expect(files["out/fixture/styled.svelte"]).toContain(".cls-1");
  });

  it("generates runes-mode components with runes: true", async () => {
    const files = await generate(svelte({ outputPath: "out", runes: true }));

    for (const [file, source] of Object.entries(files)) {
      expect(() =>
        compileSvelte(source, {
          filename: file,
          runes: true,
          generate: "server",
        }),
      ).not.toThrow();
    }
  });

  it("writes to src/components/icons by default", async () => {
    const files = await generate(svelte());

    expect(files).toHaveProperty(["src/components/icons/mdi/home.svelte"]);
  });
});

describe("qwik plugin", () => {
  useFakeIconify();

  it("generates components that the Qwik optimizer compiles", async () => {
    const files = await generate(qwik({ outputPath: "out" }));

    const optimizer = await createOptimizer();
    const result = await optimizer.transformModules({
      srcDir: process.cwd(),
      rootDir: process.cwd(),
      input: Object.entries(files).map(([file, code]) => ({
        path: file,
        code,
      })),
      entryStrategy: { type: "inline" },
      transpileTs: true,
      transpileJsx: true,
    });

    expect(result.diagnostics.map((d) => `${d.file}: ${d.message}`)).toEqual(
      [],
    );
    expect(files["out/fixture/styled.tsx"]).toContain(".cls-1{fill:#e30613;}");
  });
});
