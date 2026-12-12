import { describe, expect, it, vi } from "@effect/vitest";
import {
  Effect,
  Fiber,
  FileSystem,
  Layer,
  Logger,
  Path,
  PlatformError,
} from "effect";
import { FileWriteError } from "../../domain/errors/file-write-error";
import type { Icon } from "../../domain/icon";
import type {
  MoniconPluginFile,
  MoniconPluginFunction,
  MoniconPluginInstance,
} from "../ports/plugin";
import { runPlugins, type RunPluginsInput } from "./run-plugins";

/** Wait, in real time, until `assertion` passes */
const eventually = (assertion: () => void) =>
  Effect.promise(() => vi.waitFor(assertion));

const icons: Icon[] = [
  { name: "mdi:home", body: "", width: 24, height: 24, svg: "<svg/>" },
];

const hookNames = [
  "onPluginsLoad",
  "beforeGenerate",
  "generate",
  "afterGenerate",
  "beforeWriteFiles",
  "afterWriteFiles",
] as const;

/** A plugin whose hooks record their calls in `calls`, as "name:hook" */
const recordingPlugin =
  (
    name: string,
    calls: string[],
    overrides: Partial<MoniconPluginInstance> = {},
  ): MoniconPluginFunction =>
  () =>
    ({
      name,
      ...Object.fromEntries(
        hookNames.map((hook) => [
          hook,
          vi.fn(async () => {
            calls.push(`${name}:${hook}`);
            return hook === "generate"
              ? [{ path: `/out/${name}.txt`, content: name }]
              : undefined;
          }),
        ]),
      ),
      ...overrides,
    }) as MoniconPluginInstance;

const setup = () => {
  const written: MoniconPluginFile[] = [];
  const logs: unknown[] = [];

  const writeFile = vi.fn(
    (
      path: string,
      content: string,
    ): ReturnType<FileSystem.FileSystem["writeFileString"]> =>
      Effect.sync(() => void written.push({ path, content })),
  );

  const services = Layer.mergeAll(
    FileSystem.layerNoop({
      makeDirectory: () => Effect.void,
      writeFileString: writeFile,
    }),
    Path.layer,
    Logger.layer([Logger.make(({ message }) => logs.push(message))]),
  );

  const run = (
    plugins: MoniconPluginFunction[],
    input: Partial<RunPluginsInput> = {},
  ) =>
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
  it.effect("calls the hooks in order and writes the generated files", () =>
    Effect.gen(function* () {
      const calls: string[] = [];
      const { run, written } = setup();

      const files = yield* run([recordingPlugin("a", calls)]);

      expect(calls).toEqual(hookNames.map((hook) => `a:${hook}`));
      expect(files).toEqual([{ path: "/out/a.txt", content: "a" }]);
      expect(written).toEqual(files);
    }),
  );

  it.effect(
    "calls every plugin's hook of one phase before the next phase",
    () =>
      Effect.gen(function* () {
        const calls: string[] = [];
        const { run } = setup();

        yield* run([recordingPlugin("a", calls), recordingPlugin("b", calls)]);

        expect(calls.slice(0, 2).sort()).toEqual([
          "a:onPluginsLoad",
          "b:onPluginsLoad",
        ]);
        expect(calls.slice(-4, -2).sort()).toEqual([
          "a:beforeWriteFiles",
          "b:beforeWriteFiles",
        ]);
        expect(calls.slice(-2).sort()).toEqual([
          "a:afterWriteFiles",
          "b:afterWriteFiles",
        ]);
      }),
  );

  it.effect(
    "passes the context to the hooks, with a logger that logs through Effect",
    () =>
      Effect.gen(function* () {
        const generate = vi.fn(() => []);
        const onPluginsLoad = vi.fn(
          (context: { logger: { warn(message: string): void } }) =>
            context.logger.warn("from a hook"),
        );
        const { run, logs } = setup();

        yield* run([() => ({ name: "a", generate, onPluginsLoad })], {
          configUpdated: true,
        });

        expect(onPluginsLoad).toHaveBeenCalledWith({
          configFilePath: "/monicon.config.ts",
          configUpdated: true,
          logger: expect.any(Object),
          plugins: ["a"],
        });
        expect(generate).toHaveBeenCalledWith(
          expect.objectContaining({ icons }),
        );
        expect(logs).toEqual([["from a hook"]]);
      }),
  );

  it.effect("calls hooks with the plugin as `this`", () =>
    Effect.gen(function* () {
      const { run } = setup();
      let self: unknown;

      const plugin = {
        name: "a",
        generate() {
          self = this;
          return [];
        },
      };

      yield* run([() => plugin]);

      expect(self).toBe(plugin);
    }),
  );

  it.effect("fails with PluginError for a plugin without a generate hook", () =>
    Effect.gen(function* () {
      const { run, writeFile } = setup();
      const plugin = (() => ({
        name: "a",
      })) as unknown as MoniconPluginFunction;

      const error = yield* Effect.flip(run([plugin]));

      expect(error).toMatchObject({
        _tag: "PluginError",
        plugin: "a",
        hook: "generate",
      });
      expect(error.message).toBe(
        'The "a" plugin failed in "generate". TypeError: The plugin has no generate hook.',
      );
      expect(writeFile).not.toHaveBeenCalled();
    }),
  );

  it.effect(
    "fails with PluginError naming the plugin and hook, and doesn't write",
    () =>
      Effect.gen(function* () {
        const calls: string[] = [];
        const cause = new Error("boom");
        const { run, writeFile } = setup();

        const error = yield* Effect.flip(
          run([
            recordingPlugin("a", calls, {
              afterGenerate: async () => {
                throw cause;
              },
            }),
          ]),
        );

        expect(error).toMatchObject({
          _tag: "PluginError",
          plugin: "a",
          hook: "afterGenerate",
          cause,
        });
        expect(error.message).toBe(
          'The "a" plugin failed in "afterGenerate". Error: boom',
        );
        expect(calls).not.toContain("a:beforeWriteFiles");
        expect(writeFile).not.toHaveBeenCalled();
      }),
  );

  it.effect("fails with the FileWriteError of a failed write", () =>
    Effect.gen(function* () {
      const calls: string[] = [];
      const { run, writeFile } = setup();
      const cause = PlatformError.systemError({
        _tag: "PermissionDenied",
        module: "FileSystem",
        method: "writeFile",
      });
      writeFile.mockReturnValue(Effect.fail(cause));

      const error = yield* Effect.flip(run([recordingPlugin("a", calls)]));

      expect(error).toBeInstanceOf(FileWriteError);
      expect(error).toMatchObject({ path: "/out/a.txt", cause });
      expect(calls).not.toContain("a:afterWriteFiles");
    }),
  );

  it.effect(
    "stops before writing when interrupted during a hook, after awaiting the hook",
    () =>
      Effect.gen(function* () {
        const calls: string[] = [];
        let finishGenerate = () => {};
        const { run, writeFile } = setup();

        const fiber = yield* Effect.forkChild(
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
          ]),
        );

        yield* eventually(() => expect(calls).toContain("a:beforeGenerate"));

        setTimeout(() => finishGenerate(), 10);
        yield* Fiber.interrupt(fiber);

        expect(calls).toEqual([
          "a:onPluginsLoad",
          "a:beforeGenerate",
          "a:generate settled",
        ]);
        expect(writeFile).not.toHaveBeenCalled();
      }),
  );

  it.effect("finishes writing when interrupted from beforeWriteFiles on", () =>
    Effect.gen(function* () {
      const calls: string[] = [];
      let finishBeforeWrite = () => {};
      const { run, written } = setup();

      const fiber = yield* Effect.forkChild(
        run([
          recordingPlugin("a", calls, {
            beforeWriteFiles: () =>
              new Promise<void>((resolve) => {
                calls.push("a:beforeWriteFiles");
                finishBeforeWrite = resolve;
              }),
          }),
        ]),
      );

      yield* eventually(() => expect(calls).toContain("a:beforeWriteFiles"));

      setTimeout(() => finishBeforeWrite(), 10);
      yield* Fiber.interrupt(fiber);

      expect(calls.at(-1)).toBe("a:afterWriteFiles");
      expect(written).toHaveLength(1);
    }),
  );
});
