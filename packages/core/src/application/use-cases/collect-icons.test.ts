import type { IconifyJSON } from "@iconify/types";
import { describe, expect, it, vi } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { IconSetFetchError } from "../../domain/errors/icon-set-fetch-error";
import { IconSets } from "../ports/icon-sets";
import type { LoaderFunction } from "../ports/loader";
import { LoaderFetch } from "../ports/loader-fetch";
import { collectIcons, type CollectIconsInput } from "./collect-icons";

const iconSet = (prefix: string, names: string[]): IconifyJSON => ({
  prefix,
  icons: Object.fromEntries(
    names.map((name) => [name, { body: `<path id="${prefix}-${name}"/>` }]),
  ),
});

const svg = (id: string) => `<svg viewBox="0 0 24 24"><path id="${id}"/></svg>`;

const loaderFetch: typeof fetch = vi.fn();

const setup = (sets: Record<string, string[]> = {}) => {
  const fetchIconSet = vi.fn(
    (
      prefix: string,
      names: ReadonlyArray<string>,
    ): ReturnType<IconSets["Service"]["fetchIconSet"]> =>
      Effect.succeed(
        sets[prefix]
          ? iconSet(
              prefix,
              sets[prefix].filter((name) => names.includes(name)),
            )
          : null,
      ),
  );
  const fetchCollection = vi.fn((prefix: string) =>
    Effect.succeed(sets[prefix] ? iconSet(prefix, sets[prefix]) : null),
  );

  const services = Layer.mergeAll(
    Layer.succeed(
      IconSets,
      IconSets.of({
        fetchIconSet,
        fetchCollection,
        searchIcons: () => Effect.succeed([]),
      }),
    ),
    Layer.succeed(
      LoaderFetch,
      LoaderFetch.of({ make: Effect.succeed(() => loaderFetch) }),
    ),
  );

  const collect = (input: Partial<CollectIconsInput>) =>
    collectIcons({ icons: [], collections: [], loaders: {}, ...input }).pipe(
      Effect.provide(services),
    );

  return { fetchIconSet, fetchCollection, collect };
};

const names = (result: { icons: { name: string }[] }) =>
  result.icons.map((icon) => icon.name);

describe("collect icons", () => {
  it.effect("returns the icons found by name, one request per prefix", () =>
    Effect.gen(function* () {
      const { collect, fetchIconSet } = setup({
        mdi: ["home", "account"],
        lucide: ["heart"],
      });

      const result = yield* collect({
        icons: ["mdi:home", "lucide:heart", "mdi:account"],
      });

      expect(names(result)).toEqual([
        "mdi:home",
        "mdi:account",
        "lucide:heart",
      ]);
      expect(result.issues).toEqual([]);
      expect(fetchIconSet.mock.calls).toEqual([
        ["mdi", ["home", "account"]],
        ["lucide", ["heart"]],
      ]);
    }),
  );

  it.effect("returns an IconNotFound issue for an unknown icon", () =>
    Effect.gen(function* () {
      const { collect } = setup({ mdi: ["home"] });

      const result = yield* collect({ icons: ["mdi:home", "mdi:missing"] });

      expect(names(result)).toEqual(["mdi:home"]);
      expect(result.issues).toEqual([
        { _tag: "IconNotFound", icon: "mdi:missing" },
      ]);
    }),
  );

  it.effect(
    "returns an UnknownCollection issue for an unknown prefix in icons and collections",
    () =>
      Effect.gen(function* () {
        const { collect } = setup({ mdi: ["home"] });

        const result = yield* collect({
          icons: ["mdii:home", "mdii:account", "mdi:home"],
          collections: ["nope"],
        });

        expect(names(result)).toEqual(["mdi:home"]);
        expect(result.issues).toEqual([
          {
            _tag: "UnknownCollection",
            source: "icons",
            prefix: "mdii",
            icons: ["mdii:home", "mdii:account"],
          },
          {
            _tag: "UnknownCollection",
            source: "collections",
            prefix: "nope",
            icons: [],
          },
        ]);
      }),
  );

  it.effect("deduplicates names and prefixes, later sources winning", () =>
    Effect.gen(function* () {
      const { collect, fetchIconSet, fetchCollection } = setup({
        mdi: ["home", "account"],
      });

      const result = yield* collect({
        icons: ["mdi:home", "mdi:home"],
        collections: ["mdi", "mdi"],
        loaders: { mdi: () => ({ home: svg("loader-home") }) },
      });

      expect(names(result)).toEqual(["mdi:home", "mdi:account"]);
      expect(result.icons[0].body).toContain("mdi-home");
      expect(fetchIconSet.mock.calls).toEqual([["mdi", ["home"]]]);
      expect(fetchCollection).toHaveBeenCalledTimes(1);
    }),
  );

  it.effect("lets a loader win over an icon fetched by name", () =>
    Effect.gen(function* () {
      const { collect } = setup({ mdi: ["home"] });

      const result = yield* collect({
        icons: ["mdi:home"],
        loaders: { mdi: () => ({ home: svg("loader-home") }) },
      });

      expect(result.icons[0].body).toContain("loader-home");
    }),
  );

  it.effect(
    "validates loader SVGs and returns an InvalidSvg issue for the broken ones",
    () =>
      Effect.gen(function* () {
        const { collect } = setup();
        const loader: LoaderFunction = vi.fn(async () => ({
          ok: svg("ok"),
          broken: "not an svg",
        }));

        const result = yield* collect({ loaders: { local: loader } });

        expect(names(result)).toEqual(["local:ok"]);
        expect(result.issues).toEqual([
          { _tag: "InvalidSvg", loader: "local", icon: "local:broken" },
        ]);
        expect(loader).toHaveBeenCalledWith({
          fetch: loaderFetch,
          logger: expect.any(Object),
        });
      }),
  );

  it.effect("fails with LoaderError when a loader throws", () =>
    Effect.gen(function* () {
      const { collect } = setup();
      const cause = new Error("no such directory");

      const error = yield* Effect.flip(
        collect({
          loaders: {
            local: () => {
              throw cause;
            },
          },
        }),
      );

      expect(error).toMatchObject({
        _tag: "LoaderError",
        loader: "local",
        cause,
      });
      expect(error.message).toBe(
        'The "local" loader failed. Error: no such directory',
      );
    }),
  );

  it.effect(
    "fails with LoaderError when a loader returns something other than an object",
    () =>
      Effect.gen(function* () {
        const { collect } = setup();

        const error = yield* Effect.flip(
          collect({ loaders: { local: () => undefined as never } }),
        );

        expect(error).toMatchObject({ _tag: "LoaderError", loader: "local" });
      }),
  );

  it.effect("fails with the error of a failed request", () =>
    Effect.gen(function* () {
      const { collect, fetchIconSet } = setup();
      const failure = new IconSetFetchError({
        url: "https://api.iconify.design/mdi.json",
        status: 502,
      });
      fetchIconSet.mockReturnValue(Effect.fail(failure));

      expect(yield* Effect.flip(collect({ icons: ["mdi:home"] }))).toBe(
        failure,
      );
    }),
  );

  it.effect("fails with InvalidIconNameError before fetching", () =>
    Effect.gen(function* () {
      const { collect, fetchIconSet } = setup({ mdi: ["home"] });

      expect(
        yield* Effect.flip(collect({ icons: ["mdi:home", "home"] })),
      ).toMatchObject({
        _tag: "InvalidIconNameError",
        input: "home",
      });
      expect(fetchIconSet).not.toHaveBeenCalled();
    }),
  );
});
