import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { rspack } from "@rspack/core";
import { generic } from "@monicon/core/plugins";
import {
  captureConsole,
  createProject,
  fakeIconify,
  useFakeIconify,
} from "@monicon/test-utils";
import { MoniconPlugin } from "../src";

describe("rspack plugin", () => {
  useFakeIconify();

  it("generates the icons before compiling", async () => {
    captureConsole();
    const project = await createProject({
      "src/index.js":
        'import home from "./icons/mdi/home.js";\nconsole.log(home);',
    });
    fakeIconify.state.delayMs = 500;

    const compiler = rspack({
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
    });

    const stats = await promisify(compiler.run.bind(compiler))();

    expect(stats?.toJson().errors).toEqual([]);
  });
});
