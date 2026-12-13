// @iconify/utils is ESM-only, so dist bundles it like Effect and the CJS build loads without
// require(esm). Subpath imports keep the bundle to these two functions.
import { getIconData } from "@iconify/utils/lib/icon-set/get-icon";
import { iconToSVG } from "@iconify/utils/lib/svg/build";
import type { IconifyJSON } from "@iconify/types";
import type { Icon } from "../icon";
import { createSvg } from "../svg/svg-icon";

/** The longest list of icon names, in characters, that one Iconify request asks for. */
export const MAX_ICON_NAMES_LENGTH = 400;

/**
 * Split names into chunks whose total length stays under `maxLength`. A name longer than the limit
 * gets a chunk of its own.
 */
export const chunkStrings = (
  strings: ReadonlyArray<string>,
  maxLength: number = MAX_ICON_NAMES_LENGTH,
) => {
  const chunks: string[][] = [];
  let currentChunk: string[] = [];
  let currentLength = 0;

  for (const str of strings) {
    if (currentChunk.length > 0 && currentLength + str.length > maxLength) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentLength = 0;
    }

    currentChunk.push(str);
    currentLength += str.length;
  }

  if (currentChunk.length > 0) chunks.push(currentChunk);

  return chunks;
};

/** Merge the partial icon sets returned for the chunks of one prefix. */
export const mergeIconSets = (a: IconifyJSON, b: IconifyJSON): IconifyJSON => ({
  ...a,
  icons: { ...a.icons, ...b.icons },
  aliases: { ...a.aliases, ...b.aliases },
  not_found: [...(a.not_found ?? []), ...(b.not_found ?? [])],
});

/**
 * Build an icon from an icon set, resolving aliases, offsets, rotations and flips
 * @returns The icon, or `null` if the set has no icon or alias with that name
 */
export const iconFromIconSet = (
  iconSet: IconifyJSON,
  name: string,
): Icon | null => {
  const data = getIconData(iconSet, name);

  if (!data) return null;

  const { body, viewBox } = iconToSVG(data);

  const [left, top, width, height] = viewBox;

  return {
    name: `${iconSet.prefix}:${name}`,
    body,
    width,
    height,
    left,
    top,
    svg: createSvg({ body, width, height, left, top }),
  };
};

/** Every icon of a full collection, aliases included. */
export const iconsFromCollection = (iconSet: IconifyJSON) =>
  [
    ...Object.keys(iconSet.icons),
    ...Object.keys(iconSet.aliases ?? {}),
  ].flatMap((name) => iconFromIconSet(iconSet, name) ?? []);
