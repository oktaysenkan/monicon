import { describe, expect, it, vi } from "vitest";
import {
  captureConsole,
  createProject,
  useFakeIconify,
} from "@monicon/test-utils";
import { bootstrap, isMoniconError, type MoniconLogger } from "../src";
import { createPlugin, svg } from "../src/plugins";
import { recordingLogger } from "./plugins/generate";

const svgIcon = '<svg viewBox="0 0 24 24"><path d="M0 0h24"/></svg>';

describe("a generation through bootstrap()", () => {
  useFakeIconify();

  it("resolves to a handle whose stop() is safe to call twice without watch mode", async () => {
    captureConsole();
    await createProject();

    const handle = await bootstrap({
      icons: ["mdi:home"],
      plugins: [svg({ outputPath: "out" })],
    });

    await expect(handle.stop()).resolves.toBeUndefined();
    await expect(handle.stop()).resolves.toBeUndefined();
  });

  it("sends every message to a custom logger, without the prefix, and keeps the console silent", async () => {
    const output = captureConsole();
    const project = await createProject();
    const { logger, messages } = recordingLogger();

    await bootstrap({
      icons: ["mdi:home", "mdi:does-not-exist"],
      plugins: [svg({ outputPath: "out" })],
      logger,
    });

    expect(messages("info")).toEqual(["Starting icon generation..."]);
    expect(messages("warn")).toEqual([
      'Icon "mdi:does-not-exist" was not found, skipping it.',
    ]);
    expect(output.logs() + output.warnings() + output.errors()).toBe("");
    expect(await project.exists("out/mdi/home.svg")).toBe(true);
  });

  it("takes a logger with a prototype over without merging it, the bootstrap() one winning", async () => {
    captureConsole();
    await createProject({
      "monicon.config.js":
        "module.exports = { logger: { info() { throw new Error('config logger') }, warn() {}, error() {} } };",
    });

    class RecordingLogger implements MoniconLogger {
      messages: string[] = [];
      info(message: string) {
        this.messages.push(message);
      }
      warn() {}
      error() {}
    }

    const logger = new RecordingLogger();

    await bootstrap({ icons: ["mdi:home"], logger });

    expect(logger.messages).toEqual(["Starting icon generation..."]);
  });

  it("passes the logger and a fetch to loaders and plugins", async () => {
    captureConsole();
    await createProject();
    const { logger } = recordingLogger();
    const cause = new Error("cause");

    await bootstrap({
      loaders: {
        local: (context) => {
          expect(context.fetch).toEqual(expect.any(Function));
          context.logger.warn("from the loader", cause);
          return { heart: svgIcon };
        },
      },
      plugins: [
        () => ({
          name: "spy",
          generate: () => [],
          onPluginsLoad: (context) => context.logger.info("from the plugin"),
        }),
      ],
      logger,
    });

    expect(logger.warn).toHaveBeenCalledWith("from the loader", cause);
    expect(logger.info).toHaveBeenCalledWith("from the plugin");
  });

  it("skips a broken SVG from a custom loader with a warning and generates the others", async () => {
    const output = captureConsole();
    const project = await createProject();

    await bootstrap({
      loaders: {
        local: () => ({ heart: svgIcon, broken: "<div>not an svg</div>" }),
      },
      plugins: [svg({ outputPath: "out" })],
    });

    expect(await project.exists("out/local/heart.svg")).toBe(true);
    expect(await project.exists("out/local/broken.svg")).toBe(false);
    expect(output.warnings()).toContain(
      '[Monicon] The icon "local:broken" from the "local" loader is not a valid SVG, skipping it.',
    );
  });

  it("rejects with LoaderError naming a loader that throws", async () => {
    captureConsole();
    await createProject();

    const error = await bootstrap({
      loaders: {
        local: () => {
          throw new Error("no such directory");
        },
      },
    }).catch((error: unknown) => error);

    expect(isMoniconError(error)).toBe(true);
    expect(error).toMatchObject({ name: "LoaderError", loader: "local" });
  });

  it("rejects with PluginError naming the plugin and hook, without writing files", async () => {
    captureConsole();
    const project = await createProject();

    const error = await bootstrap({
      icons: ["mdi:home"],
      plugins: [
        svg({ outputPath: "out" }),
        createPlugin({
          name: "broken",
          outputPath: "other",
          content: () => {
            throw new Error("template failed");
          },
        }),
      ],
    }).catch((error: unknown) => error);

    expect(isMoniconError(error)).toBe(true);
    expect(error).toMatchObject({
      name: "PluginError",
      plugin: "broken",
      hook: "generate",
    });
    expect((error as Error).message).toBe(
      'The "broken" plugin failed in "generate". Error: template failed',
    );
    expect(await project.exists("out")).toBe(false);
  });

  it("rejects with FileWriteError naming the path that can't be written", async () => {
    captureConsole();
    const project = await createProject({ blocked: "a file, not a directory" });

    const error = await bootstrap({
      icons: ["mdi:home"],
      plugins: [svg({ outputPath: "blocked" })],
    }).catch((error: unknown) => error);

    expect(isMoniconError(error)).toBe(true);
    expect(error).toMatchObject({
      name: "FileWriteError",
      path: project.getPath("blocked/mdi/home.svg"),
    });
  });
});
