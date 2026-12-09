import { Data } from "effect";

/**
 * An icon the engine skips. Use cases return issues as values, and a generation logs them as
 * warnings.
 * - `IconNotFound`: the collection exists, the icon doesn't.
 * - `UnknownCollection`: Iconify doesn't know a prefix from `icons` (`source: "icons"`, with the
 *   skipped icon names) or from `collections` (`source: "collections"`).
 * - `InvalidSvg`: a loader returned something that isn't an SVG.
 */
export type Issue = Data.TaggedEnum<{
  IconNotFound: { readonly icon: string };
  UnknownCollection: {
    readonly source: "icons" | "collections";
    readonly prefix: string;
    readonly icons: ReadonlyArray<string>;
  };
  InvalidSvg: { readonly loader: string; readonly icon: string };
}>;

export const Issue = Data.taggedEnum<Issue>();

/** The warning for an issue, with the wording of 2.x. */
export const issueMessage = Issue.$match({
  IconNotFound: ({ icon }) => `Icon "${icon}" was not found, skipping it.`,
  UnknownCollection: ({ source, prefix, icons }) =>
    source === "collections"
      ? `Unknown icon collection "${prefix}" in "collections", skipping it.`
      : `Unknown icon collection "${prefix}", skipping ${icons.map((icon) => `"${icon}"`).join(", ")}.`,
  InvalidSvg: ({ loader, icon }) =>
    `The icon "${icon}" from the "${loader}" loader is not a valid SVG, skipping it.`,
});
