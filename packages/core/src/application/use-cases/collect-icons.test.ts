import type { IconifyJSON } from "@iconify/types";
import { Effect, Layer } from "effect";
import { describe, expect, it, vi } from "vitest";
import { IconSetFetchError } from "../../domain/errors/icon-set-fetch-error";
import { IconSets } from "../ports/icon-sets";
import type { LoaderFunction } from "../ports/loader";
import { LoaderFetch } from "../ports/loader-fetch";
import { collectIcons, type CollectIconsInput } from "./collect-icons";

const iconSet = (prefix: string, names: string[]): IconifyJSON => ({
  prefix,
  icons: Object.fromEntries(names.map((name) => [name, { body: `<path id="${prefix}-${name}"/>` }])),
});

const svg = (id: string) => `<svg viewBox="0 0 24 24"><path id="${id}"/></svg>`;

const loaderFetch: typeof fetch = vi.fn();

const setup = (sets: Record<string, string[]> = {}) => {
  const fetchIconSet = vi.fn(
    (prefix: string, names: ReadonlyArray<string>): ReturnType<IconSets["Service"]["fetchIconSet"]> =>
      Effect.succeed(sets[prefix] ? iconSet(prefix, sets[prefix].filter((name) => names.includes(name))) : null)
  );
  const fetchCollection = vi.fn((prefix: string) =>
    Effect.succeed(sets[prefix] ? iconSet(prefix, sets[prefix]) : null)
  );

  const services = Layer.mergeAll(
    Layer.succeed(IconSets, IconSets.of({ fetchIconSet, fetchCollection })),
    Layer.succeed(LoaderFetch, LoaderFetch.of({ make: Effect.succeed(() => loaderFetch) }))
  );

  const collect = (input: Partial<CollectIconsInput>) =>
    Effect.runPromise(
      collectIcons({ icons: [], collections: [], loaders: {}, ...input }).pipe(Effect.provide(services))
    );

  return { fetchIconSet, fetchCollection, collect };
};

const names = (result: { icons: { name: string }[] }) => result.icons.map((icon) => icon.name);

describe("collect icons", () => {
  it("returns the icons found by name, one request per prefix", async () => {
    const { collect, fetchIconSet } = setup({ mdi: ["home", "account"], lucide: ["heart"] });

    const result = await collect({ icons: ["mdi:home", "lucide:heart", "mdi:account"] });

    expect(names(result)).toEqual(["mdi:home", "mdi:account", "lucide:heart"]);
    expect(result.issues).toEqual([]);
    expect(fetchIconSet.mock.calls).toEqual([
      ["mdi", ["home", "account"]],
      ["lucide", ["heart"]],
    ]);
  });

  it("returns an IconNotFound issue for an unknown icon", async () => {
    const { collect } = setup({ mdi: ["home"] });

    const result = await collect({ icons: ["mdi:home", "mdi:missing"] });

    expect(names(result)).toEqual(["mdi:home"]);
    expect(result.issues).toEqual([{ _tag: "IconNotFound", icon: "mdi:missing" }]);
  });

  it("returns an UnknownCollection issue for an unknown prefix in icons and collections", async () => {
    const { collect } = setup({ mdi: ["home"] });

    const result = await collect({ icons: ["mdii:home", "mdii:account", "mdi:home"], collections: ["nope"] });

    expect(names(result)).toEqual(["mdi:home"]);
    expect(result.issues).toEqual([
      { _tag: "UnknownCollection", source: "icons", prefix: "mdii", icons: ["mdii:home", "mdii:account"] },
      { _tag: "UnknownCollection", source: "collections", prefix: "nope", icons: [] },
    ]);
  });

  it("deduplicates names and prefixes, later sources winning", async () => {
    const { collect, fetchIconSet, fetchCollection } = setup({ mdi: ["home", "account"] });

    const result = await collect({
      icons: ["mdi:home", "mdi:home"],
      collections: ["mdi", "mdi"],
      loaders: { mdi: () => ({ home: svg("loader-home") }) },
    });

    expect(names(result)).toEqual(["mdi:home", "mdi:account"]);
    expect(result.icons[0].body).toContain("mdi-home");
    expect(fetchIconSet.mock.calls).toEqual([["mdi", ["home"]]]);
    expect(fetchCollection).toHaveBeenCalledTimes(1);
  });

  it("lets a loader win over an icon fetched by name", async () => {
    const { collect } = setup({ mdi: ["home"] });

    const result = await collect({
      icons: ["mdi:home"],
      loaders: { mdi: () => ({ home: svg("loader-home") }) },
    });

    expect(result.icons[0].body).toContain("loader-home");
  });

  it("validates loader SVGs and returns an InvalidSvg issue for the broken ones", async () => {
    const { collect } = setup();
    const loader: LoaderFunction = vi.fn(async () => ({ ok: svg("ok"), broken: "not an svg" }));

    const result = await collect({ loaders: { local: loader } });

    expect(names(result)).toEqual(["local:ok"]);
    expect(result.issues).toEqual([{ _tag: "InvalidSvg", loader: "local", icon: "local:broken" }]);
    expect(loader).toHaveBeenCalledWith({ fetch: loaderFetch, logger: expect.any(Object) });
  });

  it("fails with LoaderError when a loader throws", async () => {
    const { collect } = setup();
    const cause = new Error("no such directory");

    const error = await collect({
      loaders: {
        local: () => {
          throw cause;
        },
      },
    }).catch((error: unknown) => error);

    expect(error).toMatchObject({ _tag: "LoaderError", loader: "local", cause });
    expect((error as Error).message).toBe('The "local" loader failed. Error: no such directory');
  });

  it("fails with LoaderError when a loader returns something other than an object", async () => {
    const { collect } = setup();

    const error = await collect({ loaders: { local: () => undefined as never } }).catch((error: unknown) => error);

    expect(error).toMatchObject({ _tag: "LoaderError", loader: "local" });
  });

  it("fails with the error of a failed request", async () => {
    const { collect, fetchIconSet } = setup();
    const failure = new IconSetFetchError({ url: "https://api.iconify.design/mdi.json", status: 502 });
    fetchIconSet.mockReturnValue(Effect.fail(failure));

    await expect(collect({ icons: ["mdi:home"] })).rejects.toBe(failure);
  });

  it("fails with InvalidIconNameError before fetching", async () => {
    const { collect, fetchIconSet } = setup({ mdi: ["home"] });

    await expect(collect({ icons: ["mdi:home", "home"] })).rejects.toMatchObject({
      _tag: "InvalidIconNameError",
      input: "home",
    });
    expect(fetchIconSet).not.toHaveBeenCalled();
  });
});
