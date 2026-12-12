import { describe, expect, it, vi } from "@effect/vitest";
import type { IconifyJSON } from "@iconify/types";
import {
  Effect,
  Exit,
  FileSystem,
  Layer,
  Path,
  Predicate,
  Queue,
  Scope,
  Stream,
} from "effect";
import { TestClock } from "effect/testing";
import { IconSetFetchError } from "../../domain/errors/icon-set-fetch-error";
import { InvalidConfigError } from "../../domain/errors/invalid-config-error";
import * as EffectLogger from "../../infrastructure/logger/effect-logger";
import { IconSets } from "../ports/icon-sets";
import { LoaderFetch } from "../ports/loader-fetch";
import type { MoniconPluginFunction } from "../ports/plugin";
import { generate } from "./generate";
import {
  CONFIG_CHANGE_FAILED,
  DEFAULT_RETRY_DELAYS,
  FIRST_GENERATION_FAILED,
  type RetryDelays,
  retryingIn,
  watchConfig,
} from "./watch-config";

type Config = { icons: string[] };

const iconSet = (
  prefix: string,
  names: ReadonlyArray<string>,
): IconifyJSON => ({
  prefix,
  icons: Object.fromEntries(names.map((name) => [name, { body: "<path/>" }])),
});

/** Wait, in real time, until `assertion` passes */
const eventually = (assertion: () => void) =>
  Effect.promise(() => vi.waitFor(assertion));

/**
 * A watch over fake services, closed when the test ends. Requests for the icons in `slow` wait
 * until `release(name)`, and requests for the sets in `down` fail; the plugin records the hooks it
 * runs; `change()` fires a config change. Failed requests are tried again after the default
 * delays, or `retryDelays`.
 */
const setup = Effect.fnUntraced(function* (
  options: {
    slowBeforeWrite?: boolean;
    initial?: Config;
    /** Without a config file to watch */
    noConfigFile?: boolean;
    retryDelays?: RetryDelays;
  } = {},
) {
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const hooks: string[] = [];
  const written: string[] = [];
  const pending = new Map<string, () => void>();
  const slow = new Set<string>();
  const down = new Set<string>();

  const changes = yield* Queue.unbounded<void>();
  const scope = yield* Scope.make();
  yield* Effect.addFinalizer(() => Scope.close(scope, Exit.void));

  const iconSets = Layer.succeed(
    IconSets,
    IconSets.of({
      fetchIconSet: (prefix, names) =>
        down.has(prefix)
          ? Effect.fail(
              new IconSetFetchError({
                url: `https://api.iconify.design/${prefix}.json`,
                status: 503,
              }),
            )
          : names.some((name) => slow.has(name))
            ? Effect.callback<IconifyJSON | null>((resume) => {
                pending.set(names[0], () =>
                  resume(Effect.succeed(iconSet(prefix, names))),
                );
              })
            : Effect.succeed(iconSet(prefix, names)),
      fetchCollection: () => Effect.succeed(null),
      searchIcons: () => Effect.succeed([]),
    }),
  );

  const services = Layer.mergeAll(
    iconSets,
    Layer.succeed(
      LoaderFetch,
      LoaderFetch.of({ make: Effect.succeed(() => fetch) }),
    ),
    FileSystem.layerNoop({
      makeDirectory: () => Effect.void,
      writeFileString: (path) => Effect.sync(() => void written.push(path)),
    }),
    Path.layer,
    EffectLogger.layer(logger),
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
      if (options.slowBeforeWrite && started)
        return new Promise<void>((resolve) => (releaseBeforeWrite = resolve));
    },
    afterWriteFiles: () => void hooks.push("afterWriteFiles"),
  });

  const configs: Array<Config | InvalidConfigError> = [];
  // Like reading the file again: the latest content wins
  const reloadConfig = vi.fn(() => {
    const next = configs.at(-1)!;
    return Predicate.isTagged(next, "InvalidConfigError")
      ? Effect.fail(next)
      : Effect.succeed(next);
  });

  const watch = watchConfig(
    options.noConfigFile ? null : Stream.fromQueue(changes),
    {
      initial: options.initial ?? { icons: [] },
      reload: Effect.suspend(reloadConfig),
      isTransient: (error) => Predicate.isTagged(error, "IconSetFetchError"),
      retryDelays: options.retryDelays ?? DEFAULT_RETRY_DELAYS,
      generate: (config: Config) =>
        generate({
          icons: config.icons,
          collections: [],
          loaders: {},
          plugins: [plugin],
          configFilePath: "/monicon.config.ts",
          configUpdated: true,
        }),
    },
  );

  return {
    logger,
    hooks,
    written,
    reloadConfig,
    slow,
    down,
    /** Run the first generation and start watching; the hooks and files record what follows */
    start: watch.pipe(
      Scope.provide(scope),
      Effect.provide(services),
      Effect.andThen(
        Effect.sync(() => {
          started = true;
          hooks.length = 0;
          written.length = 0;
        }),
      ),
    ),
    stop: Scope.close(scope, Exit.void),
    change: (next: Config | InvalidConfigError) =>
      Effect.sync(() => configs.push(next)).pipe(
        Effect.andThen(Queue.offer(changes, undefined)),
      ),
    release: (name: string) => pending.get(name)?.(),
    isPending: (name: string) => pending.has(name),
    releaseBeforeWrite: () => releaseBeforeWrite(),
  };
});

/** The messages the logger's `error` was called with, in order */
const errorMessages = (logger: { error: { mock: { calls: unknown[][] } } }) =>
  logger.error.mock.calls.map(([message]) => message);

describe("watch config", () => {
  it.effect("regenerates on a config change", () =>
    Effect.gen(function* () {
      const watch = yield* setup();
      yield* watch.start;

      yield* watch.change({ icons: ["mdi:home"] });

      yield* eventually(() => expect(watch.written).toEqual(["mdi:home"]));
      expect(watch.logger.info).toHaveBeenCalledWith(
        "Config updated, re-generating icons...",
      );
    }),
  );

  it.effect(
    "interrupts a generation that hasn't started writing: no files written, later hooks not called",
    () =>
      Effect.gen(function* () {
        const watch = yield* setup();
        watch.slow.add("account");
        yield* watch.start;

        yield* watch.change({ icons: ["mdi:account"] });
        yield* eventually(() => expect(watch.isPending("account")).toBe(true));

        yield* watch.change({ icons: ["mdi:home"] });

        yield* eventually(() => expect(watch.written).toEqual(["mdi:home"]));
        expect(watch.hooks).toEqual([
          "generate mdi:home",
          "beforeWriteFiles",
          "afterWriteFiles",
        ]);
      }),
  );

  it.live("lets a generation finish once it has reached beforeWriteFiles", () =>
    Effect.gen(function* () {
      const watch = yield* setup({ slowBeforeWrite: true });
      yield* watch.start;

      yield* watch.change({ icons: ["mdi:account"] });
      yield* eventually(() =>
        expect(watch.hooks).toContain("beforeWriteFiles"),
      );

      yield* watch.change({ icons: ["mdi:home"] });
      yield* Effect.sleep("20 millis");
      expect(watch.written).toEqual([]);

      watch.releaseBeforeWrite();
      yield* eventually(() =>
        expect(
          watch.hooks.filter((hook) => hook === "beforeWriteFiles"),
        ).toHaveLength(2),
      );
      watch.releaseBeforeWrite();

      yield* eventually(() =>
        expect(watch.written).toEqual(["mdi:account", "mdi:home"]),
      );
      expect(watch.hooks.slice(0, 3)).toEqual([
        "generate mdi:account",
        "beforeWriteFiles",
        "afterWriteFiles",
      ]);
    }),
  );

  it.effect("logs an invalid new config and keeps watching", () =>
    Effect.gen(function* () {
      const watch = yield* setup();
      yield* watch.start;
      const invalid = new InvalidConfigError({
        path: "icons",
        reason: "Expected an array of strings",
      });

      yield* watch.change(invalid);
      yield* eventually(() =>
        expect(watch.logger.error).toHaveBeenCalledWith(
          CONFIG_CHANGE_FAILED,
          invalid,
        ),
      );

      yield* watch.change({ icons: ["mdi:home"] });
      yield* eventually(() => expect(watch.written).toEqual(["mdi:home"]));
    }),
  );

  it.effect("keeps watching when the logger throws", () =>
    Effect.gen(function* () {
      const watch = yield* setup();
      yield* watch.start;
      watch.logger.info.mockImplementationOnce(() => {
        throw new Error("logger failed");
      });

      yield* watch.change({ icons: ["mdi:account"] });
      yield* eventually(() => expect(watch.logger.error).toHaveBeenCalled());

      yield* watch.change({ icons: ["mdi:home"] });
      yield* eventually(() => expect(watch.written).toEqual(["mdi:home"]));
    }),
  );

  it.effect("logs a failed generation, without raising it", () =>
    Effect.gen(function* () {
      const watch = yield* setup();
      yield* watch.start;

      yield* watch.change({ icons: ["home"] });

      yield* eventually(() =>
        expect(watch.logger.error).toHaveBeenCalledWith(
          CONFIG_CHANGE_FAILED,
          expect.objectContaining({ _tag: "InvalidIconNameError" }),
        ),
      );
    }),
  );

  it.effect(
    "closing the scope interrupts a running generation before writing",
    () =>
      Effect.gen(function* () {
        const watch = yield* setup();
        watch.slow.add("account");
        yield* watch.start;

        yield* watch.change({ icons: ["mdi:account"] });
        yield* eventually(() => expect(watch.isPending("account")).toBe(true));

        yield* watch.stop;

        expect(watch.written).toEqual([]);
        expect(watch.hooks).toEqual([]);
      }),
  );

  it.live("doesn't regenerate after the scope closes", () =>
    Effect.gen(function* () {
      const watch = yield* setup();
      yield* watch.start;

      yield* watch.stop;
      yield* watch.change({ icons: ["mdi:home"] });
      yield* Effect.sleep("20 millis");

      expect(watch.reloadConfig).not.toHaveBeenCalled();
      expect(watch.written).toEqual([]);
    }),
  );
});

describe("watch config: failed generations", () => {
  const iconifyDown = expect.objectContaining({ _tag: "IconSetFetchError" });

  it.effect(
    "keeps watching when the first generation fails, and applies the next config change",
    () =>
      Effect.gen(function* () {
        const watch = yield* setup({ initial: { icons: ["home"] } });

        yield* watch.start;

        expect(watch.logger.error).toHaveBeenCalledWith(
          FIRST_GENERATION_FAILED,
          expect.objectContaining({ _tag: "InvalidIconNameError" }),
        );

        yield* watch.change({ icons: ["mdi:home"] });
        yield* eventually(() => expect(watch.written).toEqual(["mdi:home"]));
      }),
  );

  it.effect(
    "fails when the first generation fails and nothing would try it again",
    () =>
      Effect.gen(function* () {
        const watch = yield* setup({
          initial: { icons: ["home"] },
          noConfigFile: true,
        });

        expect(yield* Effect.flip(watch.start)).toMatchObject({
          _tag: "InvalidIconNameError",
        });
      }),
  );

  it.effect(
    "tries a first generation whose request failed again, until it succeeds",
    () =>
      Effect.gen(function* () {
        const watch = yield* setup({
          initial: { icons: ["mdi:home"] },
          noConfigFile: true,
        });
        watch.down.add("mdi");

        yield* watch.start;
        expect(watch.logger.error).toHaveBeenCalledWith(
          retryingIn(FIRST_GENERATION_FAILED, 5_000),
          iconifyDown,
        );

        yield* TestClock.adjust("5 seconds");
        yield* eventually(() =>
          expect(watch.logger.error).toHaveBeenCalledTimes(2),
        );
        watch.down.delete("mdi");

        yield* TestClock.adjust("10 seconds");
        yield* eventually(() => expect(watch.written).toEqual(["mdi:home"]));
      }),
  );

  it.effect("waits twice as long after each failed try, up to a minute", () =>
    Effect.gen(function* () {
      const watch = yield* setup({ initial: { icons: ["mdi:home"] } });
      watch.down.add("mdi");

      yield* watch.start;

      for (const [tries, delay] of [5, 10, 20, 40, 60, 60].entries()) {
        yield* eventually(() =>
          expect(watch.logger.error).toHaveBeenCalledTimes(tries + 1),
        );
        yield* TestClock.adjust(`${delay} seconds`);
      }

      yield* eventually(() =>
        expect(watch.logger.error).toHaveBeenCalledTimes(7),
      );
      expect(errorMessages(watch.logger)).toEqual(
        [5_000, 10_000, 20_000, 40_000, 60_000, 60_000, 60_000].map((delay) =>
          retryingIn(FIRST_GENERATION_FAILED, delay),
        ),
      );
    }),
  );

  it.effect("tries a config change whose request failed again", () =>
    Effect.gen(function* () {
      const watch = yield* setup();
      yield* watch.start;
      watch.down.add("mdi");

      yield* watch.change({ icons: ["mdi:home"] });
      yield* eventually(() =>
        expect(watch.logger.error).toHaveBeenCalledWith(
          retryingIn(CONFIG_CHANGE_FAILED, 5_000),
          iconifyDown,
        ),
      );
      watch.down.delete("mdi");

      yield* TestClock.adjust("5 seconds");
      yield* eventually(() => expect(watch.written).toEqual(["mdi:home"]));
    }),
  );

  it.live("stops trying a config again once it changes", () =>
    Effect.gen(function* () {
      const watch = yield* setup({
        initial: { icons: ["mdi:account"] },
        retryDelays: { first: 20, max: 80 },
      });
      watch.down.add("mdi");
      yield* watch.start;

      yield* watch.change({ icons: ["lucide:heart"] });
      yield* eventually(() => expect(watch.written).toEqual(["lucide:heart"]));
      watch.down.delete("mdi");
      yield* Effect.sleep("200 millis");

      expect(watch.written).toEqual(["lucide:heart"]);
    }),
  );

  it.live("stops trying again once the scope closes", () =>
    Effect.gen(function* () {
      const watch = yield* setup({
        initial: { icons: ["mdi:home"] },
        retryDelays: { first: 20, max: 80 },
      });
      watch.down.add("mdi");
      yield* watch.start;

      yield* watch.stop;
      watch.down.delete("mdi");
      yield* Effect.sleep("200 millis");

      expect(watch.written).toEqual([]);
    }),
  );
});
