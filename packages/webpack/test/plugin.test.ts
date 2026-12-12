import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import webpack from "webpack";
import { generic } from "@monicon/core/plugins";
import {
  captureConsole,
  createProject,
  fakeIconify,
  useFakeIconify,
} from "@monicon/test-utils";
import { MoniconPlugin } from "../src";

describe("webpack plugin", () => {
  useFakeIconify();

  it("generates the icons before compiling", async () => {
    captureConsole();
    const project = await createProject({
      "src/index.js":
        'import home from "./icons/mdi/home.js";\nconsole.log(home);',
    });
    fakeIconify.state.delayMs = 500;

    const compiler = webpack({
      mode: "production",
      context: project.path,
      entry: "./src/index.js",
      output: { path: path.join(project.path, "dist") },
      plugins: [
        new MoniconPlugin({
          icons: ["mdi:home"],
          plugins: [
            generic({
              outputPath: "src/icons",
              extension: "js",
              content: (icon) => `export default ${JSON.stringify(icon.svg)};`,
            }),
          ],
        }),
      ],
    })!;

    const stats = await promisify(compiler.run.bind(compiler))();

    expect(stats?.toJson().errors).toEqual([]);
  });
});

describe("webpack plugin shutdown", () => {
  useFakeIconify();

  it("stops watching the config when the compiler closes", async () => {
    captureConsole();
    const config = (icons: string[]) =>
      `module.exports = { icons: ${JSON.stringify(icons)} };`;
    const project = await createProject({
      "src/index.js":
        'import home from "./icons/mdi/home.js";\nconsole.log(home);',
      "monicon.config.js": config(["mdi:home"]),
    });

    const compiler = webpack({
      mode: "production",
      context: project.path,
      entry: "./src/index.js",
      output: { path: path.join(project.path, "dist") },
      plugins: [
        new MoniconPlugin({
          watch: true,
          plugins: [
            generic({
              outputPath: "src/icons",
              extension: "js",
              content: (icon) => `export default ${JSON.stringify(icon.svg)};`,
            }),
          ],
        }),
      ],
    })!;

    await promisify(compiler.run.bind(compiler))();
    await new Promise((resolve) => setTimeout(resolve, 300));
    await promisify(compiler.close.bind(compiler))();

    await project.writeFile(
      "monicon.config.js",
      config(["mdi:home", "mdi:account"]),
    );
    await new Promise((resolve) => setTimeout(resolve, 1000));

    expect(await project.exists("src/icons/mdi/account.js")).toBe(false);
  });
});
