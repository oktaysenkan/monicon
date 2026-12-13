import type { IconifyJSON } from "@iconify/types";
import { describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, Layer, Logger, Path } from "effect";
import { IconSets } from "../ports/icon-sets";
import { LoaderFetch } from "../ports/loader-fetch";
import type { MoniconPluginFile } from "../ports/plugin";
import { generate, type GenerateInput } from "./generate";

const mdi: IconifyJSON = {
  prefix: "mdi",
  icons: { home: { body: "<path/>" } },
};

const setup = () => {
  const written: MoniconPluginFile[] = [];
  const warnings: unknown[] = [];

  const services = Layer.mergeAll(
    Layer.succeed(
      IconSets,
      IconSets.of({
        fetchIconSet: (prefix) => Effect.succeed(prefix === "mdi" ? mdi : null),
        fetchCollection: () => Effect.succeed(null),
        searchIcons: () => Effect.succeed([]),
      }),
    ),
    Layer.succeed(
      LoaderFetch,
      LoaderFetch.of({ make: Effect.succeed(() => fetch) }),
    ),
    FileSystem.layerNoop({
      makeDirectory: () => Effect.void,
      writeFileString: (path, content) =>
        Effect.sync(() => void written.push({ path, content })),
    }),
    Path.layer,
    Logger.layer([
      Logger.make(({ logLevel, message }) => {
        if (logLevel === "Warn") warnings.push(...(message as unknown[]));
      }),
    ]),
  );

  const input: GenerateInput = {
    icons: ["mdi:home", "mdi:missing", "nope:x"],
    collections: [],
    loaders: {},
    plugins: [
      ({ icons }) => ({
        name: "names",
        generate: () => icons.map((icon) => ({ path: icon.name, content: "" })),
      }),
    ],
    configFilePath: "/monicon.config.ts",
    configUpdated: false,
  };

  const run = (overrides: Partial<GenerateInput> = {}) =>
    generate({ ...input, ...overrides }).pipe(Effect.provide(services));

  return { written, warnings, run };
};

describe("generate", () => {
  it.effect(
    "collects the icons, warns about the skipped ones, then writes the plugins' files",
    () =>
      Effect.gen(function* () {
        const { run, written, warnings } = setup();

        const generation = yield* run();

        expect(generation).toEqual({
          files: [{ path: "mdi:home", content: "" }],
          issues: [
            { _tag: "IconNotFound", icon: "mdi:missing" },
            {
              _tag: "UnknownCollection",
              source: "icons",
              prefix: "nope",
              icons: ["nope:x"],
            },
          ],
        });
        expect(warnings).toEqual([
          'Icon "mdi:missing" was not found, skipping it.',
          'Unknown icon collection "nope", skipping "nope:x".',
        ]);
        expect(written).toEqual(generation.files);
      }),
  );

  it.effect("warns about the issues even when a plugin then fails", () =>
    Effect.gen(function* () {
      const { run, warnings, written } = setup();

      const error = yield* Effect.flip(
        run({
          plugins: [
            () => ({
              name: "broken",
              generate: () => {
                throw new Error("boom");
              },
            }),
          ],
        }),
      );

      expect(error).toMatchObject({
        _tag: "PluginError",
        plugin: "broken",
        hook: "generate",
      });
      expect(warnings).toHaveLength(2);
      expect(written).toEqual([]);
    }),
  );
});
