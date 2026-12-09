import { Effect, Fiber, FileSystem, Layer, Logger, Path, PlatformError } from "effect";
import { describe, expect, it, vi } from "vitest";
import { FileWriteError } from "../../domain/errors/file-write-error";
import type { Icon } from "../../domain/icon";
import type { MoniconPluginFile, MoniconPluginFunction, MoniconPluginInstance } from "../ports/plugin";
import { runPlugins, type RunPluginsInput } from "./run-plugins";

const icons: Icon[] = [{ name: "mdi:home", body: "", width: 24, height: 24, svg: "<svg/>" }];

const hookNames = ["onPluginsLoad", "beforeGenerate", "generate", "afterGenerate", "beforeWriteFiles", "afterWriteFiles"] as const;

/** A plugin whose hooks record their calls in `calls`, as "name:hook" */
const recordingPlugin = (
  name: string,
  calls: string[],
  overrides: Partial<MoniconPluginInstance> = {}
): MoniconPluginFunction => () => ({
  name,
  ...Object.fromEntries(
    hookNames.map((hook) => [
      hook,
      vi.fn(async () => {
        calls.push(`${name}:${hook}`);
        return hook === "generate" ? [{ path: `/out/${name}.txt`, content: name }] : undefined;
      }),
    ])
  ),
  ...overrides,
}) as MoniconPluginInstance;

const setup = () => {
  const written: MoniconPluginFile[] = [];
  const logs: unknown[] = [];

  const writeFile = vi.fn(
    (path: string, content: string): ReturnType<FileSystem.FileSystem["writeFileString"]> =>
      Effect.sync(() => void written.push({ path, content }))
  );

  const services = Layer.mergeAll(
    FileSystem.layerNoop({ makeDirectory: () => Effect.void, writeFileString: writeFile }),
    Path.layer,
    Logger.layer([Logger.make(({ message }) => logs.push(message))])
  );

  const run = (plugins: MoniconPluginFunction[], input: Partial<RunPluginsInput> = {}) =>
    runPlugins({
      plugins,
      icons,
      configFilePath: "/monicon.config.ts",
      configUpdated: false,
      ...input,
    }).pipe(Effect.provide(services));

  return { written, writeFile, logs, run };
};

describe("run plugins", () => {
  it("calls the hooks in order and writes the generated files", async () => {
    const calls: string[] = [];
    const { run, written } = setup();

    const files = await Effect.runPromise(run([recordingPlugin("a", calls)]));

    expect(calls).toEqual(hookNames.map((hook) => `a:${hook}`));
    expect(files).toEqual([{ path: "/out/a.txt", content: "a" }]);
    expect(written).toEqual(files);
  });

  it("calls every plugin's hook of one phase before the next phase", async () => {
    const calls: string[] = [];
    const { run } = setup();

    await Effect.runPromise(run([recordingPlugin("a", calls), recordingPlugin("b", calls)]));

    expect(calls.slice(0, 2).sort()).toEqual(["a:onPluginsLoad", "b:onPluginsLoad"]);
    expect(calls.slice(-4, -2).sort()).toEqual(["a:beforeWriteFiles", "b:beforeWriteFiles"]);
    expect(calls.slice(-2).sort()).toEqual(["a:afterWriteFiles", "b:afterWriteFiles"]);
  });

  it("passes the context to the hooks, with a logger that logs through Effect", async () => {
    const generate = vi.fn(() => []);
    const onPluginsLoad = vi.fn((context: { logger: { warn(message: string): void } }) =>
      context.logger.warn("from a hook")
    );
    const { run, logs } = setup();

    await Effect.runPromise(run([() => ({ name: "a", generate, onPluginsLoad })], { configUpdated: true }));

    expect(onPluginsLoad).toHaveBeenCalledWith({
      configFilePath: "/monicon.config.ts",
      configUpdated: true,
      logger: expect.any(Object),
      plugins: ["a"],
    });
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ icons }));
    expect(logs).toEqual([["from a hook"]]);
  });

  it("calls hooks with the plugin as `this`", async () => {
    const { run } = setup();
    let self: unknown;

    const plugin = {
      name: "a",
      generate() {
        self = this;
        return [];
      },
    };

    await Effect.runPromise(run([() => plugin]));

    expect(self).toBe(plugin);
  });

  it("fails with PluginError naming the plugin and hook, and doesn't write", async () => {
    const calls: string[] = [];
    const cause = new Error("boom");
    const { run, writeFile } = setup();

    const error = await Effect.runPromise(
      Effect.flip(
        run([
          recordingPlugin("a", calls, {
            afterGenerate: async () => {
              throw cause;
            },
          }),
        ])
      )
    );

    expect(error).toMatchObject({ _tag: "PluginError", plugin: "a", hook: "afterGenerate", cause });
    expect(error.message).toBe('The "a" plugin failed in "afterGenerate". Error: boom');
    expect(calls).not.toContain("a:beforeWriteFiles");
    expect(writeFile).not.toHaveBeenCalled();
  });

  it("fails with the FileWriteError of a failed write", async () => {
    const calls: string[] = [];
    const { run, writeFile } = setup();
    const cause = PlatformError.systemError({ _tag: "PermissionDenied", module: "FileSystem", method: "writeFile" });
    writeFile.mockReturnValue(Effect.fail(cause));

    const error = await Effect.runPromise(run([recordingPlugin("a", calls)])).catch((error: unknown) => error);

    expect(error).toBeInstanceOf(FileWriteError);
    expect(error).toMatchObject({ path: "/out/a.txt", cause });
    expect(calls).not.toContain("a:afterWriteFiles");
  });

  it("stops before writing when interrupted during a hook, after awaiting the hook", async () => {
    const calls: string[] = [];
    let finishGenerate = () => {};
    const { run, writeFile } = setup();

    const fiber = Effect.runFork(
      run([
        recordingPlugin("a", calls, {
          generate: () =>
            new Promise<MoniconPluginFile[]>((resolve) => {
              finishGenerate = () => {
                calls.push("a:generate settled");
                resolve([]);
              };
            }),
        }),
      ])
    );

    await vi.waitFor(() => expect(calls).toContain("a:beforeGenerate"));

    const interrupted = Effect.runPromise(Fiber.interrupt(fiber));
    setTimeout(() => finishGenerate(), 10);
    await interrupted;

    expect(calls).toEqual(["a:onPluginsLoad", "a:beforeGenerate", "a:generate settled"]);
    expect(writeFile).not.toHaveBeenCalled();
  });

  it("finishes writing when interrupted from beforeWriteFiles on", async () => {
    const calls: string[] = [];
    let finishBeforeWrite = () => {};
    const { run, written } = setup();

    const fiber = Effect.runFork(
      run([
        recordingPlugin("a", calls, {
          beforeWriteFiles: () =>
            new Promise<void>((resolve) => {
              calls.push("a:beforeWriteFiles");
              finishBeforeWrite = resolve;
            }),
        }),
      ])
    );

    await vi.waitFor(() => expect(calls).toContain("a:beforeWriteFiles"));

    const interrupted = Effect.runPromise(Fiber.interrupt(fiber));
    setTimeout(() => finishBeforeWrite(), 10);
    await interrupted;

    expect(calls.at(-1)).toBe("a:afterWriteFiles");
    expect(written).toHaveLength(1);
  });
});
