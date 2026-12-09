import type { IconifyJSON } from "@iconify/types";
import { Effect, Exit, FileSystem, Layer, Path, Queue, Scope, Stream } from "effect";
import { describe, expect, it, vi } from "vitest";
import { IconSetFetchError } from "../../domain/errors/icon-set-fetch-error";
import { InvalidConfigError } from "../../domain/errors/invalid-config-error";
import * as EffectLogger from "../../infrastructure/logger/effect-logger";
import { IconSets } from "../ports/icon-sets";
import { LoaderFetch } from "../ports/loader-fetch";
import type { MoniconPluginFunction } from "../ports/plugin";
import { generate } from "./generate";
import { CONFIG_CHANGE_FAILED, FIRST_GENERATION_FAILED, retryingIn, watchConfig } from "./watch-config";

type Config = { icons: string[] };

const iconSet = (prefix: string, names: ReadonlyArray<string>): IconifyJSON => ({
  prefix,
  icons: Object.fromEntries(names.map((name) => [name, { body: "<path/>" }])),
});

/**
 * A watch over fake services. Requests for the icons in `slow` wait until `release(name)`, and
 * requests for the sets in `down` fail; the plugin records the hooks it runs; `change()` fires a
 * config change. Failed requests are tried again after 20ms, then 40ms, up to 80ms.
 */
const setup = (
  options: {
    slowBeforeWrite?: boolean;
    initial?: Config;
    /** Without a config file to watch */
    noConfigFile?: boolean;
  } = {}
) => {
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const hooks: string[] = [];
  const written: string[] = [];
  const pending = new Map<string, () => void>();
  const slow = new Set<string>();
  const down = new Set<string>();

  const changes = Effect.runSync(Queue.unbounded<void>());

  const iconSets = Layer.succeed(
    IconSets,
    IconSets.of({
      fetchIconSet: (prefix, names) =>
        down.has(prefix)
          ? Effect.fail(new IconSetFetchError({ url: `https://api.iconify.design/${prefix}.json`, status: 503 }))
          : names.some((name) => slow.has(name))
          ? Effect.callback<IconifyJSON | null>((resume) => {
              pending.set(names[0], () => resume(Effect.succeed(iconSet(prefix, names))));
            })
          : Effect.succeed(iconSet(prefix, names)),
      fetchCollection: () => Effect.succeed(null),
    })
  );

  const services = Layer.mergeAll(
    iconSets,
    Layer.succeed(LoaderFetch, LoaderFetch.of({ make: Effect.succeed(() => fetch) })),
    FileSystem.layerNoop({
      makeDirectory: () => Effect.void,
      writeFileString: (path) => Effect.sync(() => void written.push(path)),
    }),
    Path.layer,
    EffectLogger.layer(logger)
  );

  let releaseBeforeWrite = () => {};
  // Generations for changes, not the first one, wait in beforeWriteFiles
  let started = false;
  const plugin: MoniconPluginFunction = ({ icons }) => ({
    name: "recording",
    generate: () => {
      hooks.push(`generate ${icons.map((icon) => icon.name)}`);
      return icons.map((icon) => ({ path: icon.name, content: "" }));
    },
    beforeWriteFiles: () => {
      hooks.push("beforeWriteFiles");
      if (options.slowBeforeWrite && started) return new Promise<void>((resolve) => (releaseBeforeWrite = resolve));
    },
    afterWriteFiles: () => void hooks.push("afterWriteFiles"),
  });

  const configs: Array<Config | InvalidConfigError> = [];
  // Like reading the file again: the latest content wins
  const reloadConfig = vi.fn(() => {
    const next = configs.at(-1)!;
    return next instanceof InvalidConfigError ? Effect.fail(next) : Effect.succeed(next);
  });

  const scope = Scope.makeUnsafe();

  const watch = watchConfig(options.noConfigFile ? null : Stream.fromQueue(changes), {
    initial: options.initial ?? { icons: [] },
    reload: Effect.suspend(reloadConfig),
    isTransient: (error) => error instanceof IconSetFetchError,
    retryDelays: { first: 20, max: 80 },
    generate: (config: Config) =>
      generate({
        icons: config.icons,
        collections: [],
        loaders: {},
        plugins: [plugin],
        configFilePath: "/monicon.config.ts",
        configUpdated: true,
      }),
  });

  return {
    logger,
    hooks,
    written,
    reloadConfig,
    slow,
    down,
    /** Run the first generation and start watching; the hooks and files record what follows */
    start: async () => {
      await Effect.runPromise(watch.pipe(Scope.provide(scope), Effect.provide(services)));
      started = true;
      hooks.length = 0;
      written.length = 0;
    },
    stop: () => Effect.runPromise(Scope.close(scope, Exit.void)),
    change: (next: Config | InvalidConfigError) => {
      configs.push(next);
      Queue.offerUnsafe(changes, undefined);
    },
    release: (name: string) => pending.get(name)?.(),
    isPending: (name: string) => pending.has(name),
    releaseBeforeWrite: () => releaseBeforeWrite(),
  };
};

describe("watch config", () => {
  it("regenerates on a config change", async () => {
    const watch = setup();
    await watch.start();

    watch.change({ icons: ["mdi:home"] });

    await vi.waitFor(() => expect(watch.written).toEqual(["mdi:home"]));
    expect(watch.logger.info).toHaveBeenCalledWith("Config updated, re-generating icons...");
  });

  it("interrupts a generation that hasn't started writing: no files written, later hooks not called", async () => {
    const watch = setup();
    watch.slow.add("account");
    await watch.start();

    watch.change({ icons: ["mdi:account"] });
    await vi.waitFor(() => expect(watch.isPending("account")).toBe(true));

    watch.change({ icons: ["mdi:home"] });

    await vi.waitFor(() => expect(watch.written).toEqual(["mdi:home"]));
    expect(watch.hooks).toEqual(["generate mdi:home", "beforeWriteFiles", "afterWriteFiles"]);
  });

  it("lets a generation finish once it has reached beforeWriteFiles", async () => {
    const watch = setup({ slowBeforeWrite: true });
    await watch.start();

    watch.change({ icons: ["mdi:account"] });
    await vi.waitFor(() => expect(watch.hooks).toContain("beforeWriteFiles"));

    watch.change({ icons: ["mdi:home"] });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(watch.written).toEqual([]);

    watch.releaseBeforeWrite();
    await vi.waitFor(() => expect(watch.hooks.filter((hook) => hook === "beforeWriteFiles")).toHaveLength(2));
    watch.releaseBeforeWrite();

    await vi.waitFor(() => expect(watch.written).toEqual(["mdi:account", "mdi:home"]));
    expect(watch.hooks.slice(0, 3)).toEqual(["generate mdi:account", "beforeWriteFiles", "afterWriteFiles"]);
  });

  it("logs an invalid new config and keeps watching", async () => {
    const watch = setup();
    await watch.start();
    const invalid = new InvalidConfigError({ path: "icons", expected: "an array of strings" });

    watch.change(invalid);
    await vi.waitFor(() => expect(watch.logger.error).toHaveBeenCalledWith(CONFIG_CHANGE_FAILED, invalid));

    watch.change({ icons: ["mdi:home"] });
    await vi.waitFor(() => expect(watch.written).toEqual(["mdi:home"]));
  });

  it("keeps watching when the logger throws", async () => {
    const watch = setup();
    await watch.start();
    watch.logger.info.mockImplementationOnce(() => {
      throw new Error("logger failed");
    });

    watch.change({ icons: ["mdi:account"] });
    await vi.waitFor(() => expect(watch.logger.error).toHaveBeenCalled());

    watch.change({ icons: ["mdi:home"] });
    await vi.waitFor(() => expect(watch.written).toEqual(["mdi:home"]));
  });

  it("logs a failed generation, without raising it", async () => {
    const watch = setup();
    await watch.start();

    watch.change({ icons: ["home"] });

    await vi.waitFor(() =>
      expect(watch.logger.error).toHaveBeenCalledWith(
        CONFIG_CHANGE_FAILED,
        expect.objectContaining({ _tag: "InvalidIconNameError" })
      )
    );
  });

  it("closing the scope interrupts a running generation before writing", async () => {
    const watch = setup();
    watch.slow.add("account");
    await watch.start();

    watch.change({ icons: ["mdi:account"] });
    await vi.waitFor(() => expect(watch.isPending("account")).toBe(true));

    await watch.stop();

    expect(watch.written).toEqual([]);
    expect(watch.hooks).toEqual([]);
  });

  it("doesn't regenerate after the scope closes", async () => {
    const watch = setup();
    await watch.start();

    await watch.stop();
    watch.change({ icons: ["mdi:home"] });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(watch.reloadConfig).not.toHaveBeenCalled();
    expect(watch.written).toEqual([]);
  });
});

describe("watch config: failed generations", () => {
  const iconifyDown = expect.objectContaining({ _tag: "IconSetFetchError" });

  it("keeps watching when the first generation fails, and applies the next config change", async () => {
    const watch = setup({ initial: { icons: ["home"] } });

    await watch.start();

    expect(watch.logger.error).toHaveBeenCalledWith(
      FIRST_GENERATION_FAILED,
      expect.objectContaining({ _tag: "InvalidIconNameError" })
    );

    watch.change({ icons: ["mdi:home"] });
    await vi.waitFor(() => expect(watch.written).toEqual(["mdi:home"]));
  });

  it("fails when the first generation fails and nothing would try it again", async () => {
    const watch = setup({ initial: { icons: ["home"] }, noConfigFile: true });

    await expect(watch.start()).rejects.toMatchObject({ _tag: "InvalidIconNameError" });
  });

  it("tries a first generation whose request failed again, until it succeeds", async () => {
    const watch = setup({ initial: { icons: ["mdi:home"] }, noConfigFile: true });
    watch.down.add("mdi");

    await watch.start();
    expect(watch.logger.error).toHaveBeenCalledWith(retryingIn(FIRST_GENERATION_FAILED, 20), iconifyDown);

    await vi.waitFor(() => expect(watch.logger.error).toHaveBeenCalledTimes(3));
    watch.down.delete("mdi");

    await vi.waitFor(() => expect(watch.written).toEqual(["mdi:home"]));
  });

  it("waits twice as long after each failed try, up to the maximum", async () => {
    const watch = setup({ initial: { icons: ["mdi:home"] } });
    watch.down.add("mdi");

    await watch.start();
    await vi.waitFor(() => expect(watch.logger.error).toHaveBeenCalledTimes(5));
    await watch.stop();

    expect(watch.logger.error.mock.calls.map(([message]) => message)).toEqual([
      retryingIn(FIRST_GENERATION_FAILED, 20),
      retryingIn(FIRST_GENERATION_FAILED, 40),
      retryingIn(FIRST_GENERATION_FAILED, 80),
      retryingIn(FIRST_GENERATION_FAILED, 80),
      retryingIn(FIRST_GENERATION_FAILED, 80),
    ]);
  });

  it("tries a config change whose request failed again", async () => {
    const watch = setup();
    await watch.start();
    watch.down.add("mdi");

    watch.change({ icons: ["mdi:home"] });
    await vi.waitFor(() =>
      expect(watch.logger.error).toHaveBeenCalledWith(retryingIn(CONFIG_CHANGE_FAILED, 20), iconifyDown)
    );
    watch.down.delete("mdi");

    await vi.waitFor(() => expect(watch.written).toEqual(["mdi:home"]));
  });

  it("stops trying a config again once it changes", async () => {
    const watch = setup({ initial: { icons: ["mdi:account"] } });
    watch.down.add("mdi");
    await watch.start();

    watch.change({ icons: ["lucide:heart"] });
    await vi.waitFor(() => expect(watch.written).toEqual(["lucide:heart"]));
    watch.down.delete("mdi");
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(watch.written).toEqual(["lucide:heart"]);
  });

  it("stops trying again once the scope closes", async () => {
    const watch = setup({ initial: { icons: ["mdi:home"] } });
    watch.down.add("mdi");
    await watch.start();

    await watch.stop();
    watch.down.delete("mdi");
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(watch.written).toEqual([]);
  });
});
