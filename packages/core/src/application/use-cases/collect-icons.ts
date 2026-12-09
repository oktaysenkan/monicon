import { Effect } from "effect";
import type { IconSetFetchError } from "../../domain/errors/icon-set-fetch-error";
import type { InvalidIconNameError } from "../../domain/errors/invalid-icon-name-error";
import { LoaderError } from "../../domain/errors/loader-error";
import type { Icon } from "../../domain/icon";
import { iconFromIconSet, iconsFromCollection } from "../../domain/iconify/icon-set";
import { Issue } from "../../domain/issue";
import { iconFromSvg } from "../../domain/svg/svg-icon";
import { parseIconName } from "../../domain/value-objects/icon-name";
import { IconSets } from "../ports/icon-sets";
import type { LoaderFunction } from "../ports/loader";
import { LoaderFetch } from "../ports/loader-fetch";
import { awaitPromise } from "../shared/await-promise";
import { contextLogger } from "../shared/context-logger";

export type CollectIconsInput = {
  /** Icon names to fetch from Iconify, "prefix:name" */
  readonly icons: ReadonlyArray<string>;
  /** Prefixes of Iconify collections to fetch in full */
  readonly collections: ReadonlyArray<string>;
  readonly loaders: Readonly<Record<string, LoaderFunction>>;
};

export type CollectedIcons = {
  readonly icons: Icon[];
  readonly issues: Issue[];
};

export type CollectIconsError = InvalidIconNameError | IconSetFetchError | LoaderError;

type SourceResult = { icons: Icon[]; issues: Issue[] };

const concat = (results: ReadonlyArray<SourceResult>): SourceResult => ({
  icons: results.flatMap((result) => result.icons),
  issues: results.flatMap((result) => result.issues),
});

/** Group icon names by prefix, keeping the first-seen order and dropping duplicates. */
const groupByPrefix = (names: ReadonlyArray<{ prefix: string; name: string }>) => {
  const groups = new Map<string, string[]>();

  for (const { prefix, name } of names) {
    const group = groups.get(prefix) ?? [];

    if (!group.includes(name)) group.push(name);

    groups.set(prefix, group);
  }

  return groups;
};

/**
 * Collect the icons of a generation from Iconify by name, from full Iconify collections and from
 * loaders, in parallel. Icons that are skipped come back as issues. When two sources return the
 * same name, loaders win over Iconify by name, and full collections over both.
 *
 * Loaders get the `fetch` of `LoaderFetch`, aborted when the generation is interrupted, and a
 * logger that logs where this Effect does.
 */
export const collectIcons = Effect.fn("collectIcons")(function* (
  input: CollectIconsInput
): Effect.fn.Return<CollectedIcons, CollectIconsError, IconSets | LoaderFetch> {
  const iconSets = yield* IconSets;
  const loaderFetch = yield* (yield* LoaderFetch).make;
  const logger = yield* contextLogger;

  const fromIconNames = Effect.gen(function* () {
    const names = yield* Effect.forEach(input.icons, parseIconName);

    const results = yield* Effect.forEach(
      groupByPrefix(names),
      ([prefix, names]) =>
        Effect.map(iconSets.fetchIconSet(prefix, names), (iconSet): SourceResult => {
          if (!iconSet) {
            return {
              icons: [],
              issues: [
                Issue.UnknownCollection({
                  source: "icons",
                  prefix,
                  icons: names.map((name) => `${prefix}:${name}`),
                }),
              ],
            };
          }

          return concat(
            names.map((name) => {
              const icon = iconFromIconSet(iconSet, name);

              return icon
                ? { icons: [icon], issues: [] }
                : { icons: [], issues: [Issue.IconNotFound({ icon: `${prefix}:${name}` })] };
            })
          );
        }),
      { concurrency: "unbounded" }
    );

    return concat(results);
  });

  const fromCollections = Effect.forEach(
    new Set(input.collections),
    (prefix) =>
      Effect.map(
        iconSets.fetchCollection(prefix),
        (iconSet): SourceResult =>
          iconSet
            ? { icons: iconsFromCollection(iconSet), issues: [] }
            : {
                icons: [],
                issues: [Issue.UnknownCollection({ source: "collections", prefix, icons: [] })],
              }
      ),
    { concurrency: "unbounded" }
  ).pipe(Effect.map(concat));

  const fromLoaders = Effect.forEach(
    Object.entries(input.loaders),
    ([loader, load]) =>
      awaitPromise((signal) => load({ fetch: loaderFetch(signal), logger })).pipe(
        Effect.flatMap((svgs) =>
          typeof svgs === "object" && svgs !== null
            ? Effect.succeed(svgs)
            : Effect.fail(new TypeError("A loader must return an object of SVGs by icon name."))
        ),
        Effect.mapError((cause) => new LoaderError({ loader, cause })),
        Effect.map((svgs) =>
          concat(
            Object.entries(svgs).map(([name, svg]): SourceResult => {
              const icon = iconFromSvg(`${loader}:${name}`, svg);

              return icon
                ? { icons: [icon], issues: [] }
                : { icons: [], issues: [Issue.InvalidSvg({ loader, icon: `${loader}:${name}` })] };
            })
          )
        )
      ),
    { concurrency: "unbounded" }
  ).pipe(Effect.map(concat));

  const results = yield* Effect.all([fromIconNames, fromLoaders, fromCollections], {
    concurrency: "unbounded",
  });

  const { icons, issues } = concat(results);

  const unique = new Map<string, Icon>();

  for (const icon of icons) unique.set(icon.name, icon);

  return { icons: Array.from(unique.values()), issues };
});
