import { getIconData, iconToSVG } from "@iconify/utils";
import type { IconifyJSON } from "@iconify/types";
import { Result } from "better-result";
import { createSvg, transformIcon } from "./svg";
import type { Icon, MoniconConfig } from "../types";

/**
 * Chunk the strings into smaller arrays
 * @param strings - The strings to chunk
 * @param maxLength - The size of the chunk
 * @returns The chunked strings
 */
export const chunkStrings = (strings: string[], maxLength: number = 400) => {
  const chunks: string[][] = [];
  let currentChunk: string[] = [];
  let currentLength: number = 0;

  for (const str of strings) {
    const stringLength = str.length;

    if (currentChunk.length > 0 && currentLength + stringLength > maxLength) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentLength = 0;
    }

    currentChunk.push(str);
    currentLength += stringLength;
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  return chunks;
};

/**
 * Parse the icons from the input
 * @param icons - The icons to parse eg: `["mdi:home", "mdi:user"]`
 * @returns The parsed icons
 */
export const parseIcons = (icons: string[]) => {
  return icons.map(parseIcon);
};

/**
 * Parse the icon from the input
 * @param icon - The icon to parse eg: `"mdi:home"`
 * @returns The parsed icon
 */
export const parseIcon = (icon: string) => {
  const parts = icon.split(":");

  if (parts.length !== 2) {
    throw new Error(
      `Invalid icon format: ${icon}. Expected format: "prefix:name"`
    );
  }

  const [prefix, name] = parts;

  return { prefix, name };
};

const ICONIFY_API_URL = "https://api.iconify.design";

const ICON_SETS_URL =
  "https://raw.githubusercontent.com/iconify/icon-sets/refs/heads/master/json";

const isIconSet = (value: unknown): value is IconifyJSON =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as IconifyJSON).prefix === "string" &&
  typeof (value as IconifyJSON).icons === "object" &&
  (value as IconifyJSON).icons !== null;

/**
 * Fetch a JSON document
 * @returns The parsed body, or `undefined` if the server answered 404
 */
const fetchJson = async (url: string): Promise<unknown> => {
  const response = await fetch(url);

  if (response.status === 404) return undefined;

  if (!response.ok) {
    throw new Error(
      `[Monicon] Request to "${url}" failed with status ${response.status} ${response.statusText}`.trim()
    );
  }

  const text = await response.text();

  const json = Result.try(() => JSON.parse(text) as unknown);

  if (json.isErr()) {
    throw new Error(`[Monicon] Unable to parse the response from "${url}".`, {
      cause: json.error.cause,
    });
  }

  return json.value;
};

/**
 * Build an icon from an icon set, resolving aliases and transformations
 * @returns The icon, or `undefined` if the set has no icon or alias with that name
 */
export const iconFromIconSet = (
  iconSet: IconifyJSON,
  name: string
): Icon | undefined => {
  const data = getIconData(iconSet, name);

  if (!data) return undefined;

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

/**
 * Merge the partial icon sets returned for each chunk of one prefix
 */
const mergeIconSets = (a: IconifyJSON, b: IconifyJSON): IconifyJSON => ({
  ...a,
  icons: { ...a.icons, ...b.icons },
  aliases: { ...a.aliases, ...b.aliases },
  not_found: [...(a.not_found ?? []), ...(b.not_found ?? [])],
});

/**
 * Get the icons from the input
 * @param icons - The icons to get
 * @returns The icons
 */
const fetchIcons = async (icons: string[]) => {
  const parsedIcons = parseIcons(Array.from(new Set(icons)));
  const namesByPrefix = new Map<string, string[]>();

  parsedIcons.forEach((icon) => {
    const names = namesByPrefix.get(icon.prefix);

    if (names) names.push(icon.name);
    else namesByPrefix.set(icon.prefix, [icon.name]);
  });

  const results = await Promise.all(
    Array.from(namesByPrefix.entries()).map(async ([prefix, names]) => {
      const responses = await Promise.all(
        chunkStrings(names).map((chunk) => {
          const url = new URL(`${ICONIFY_API_URL}/${prefix}.json`);

          url.searchParams.set("icons", chunk.join(","));

          return fetchJson(url.toString());
        })
      );

      const iconSets = responses.filter(isIconSet);

      if (iconSets.length === 0) {
        console.warn(
          `[Monicon] Unknown icon collection "${prefix}", skipping ${names
            .map((name) => `"${prefix}:${name}"`)
            .join(", ")}.`
        );
        return [];
      }

      const iconSet = iconSets.reduce(mergeIconSets);

      return names.flatMap((name) => {
        const icon = iconFromIconSet(iconSet, name);

        if (!icon) {
          console.warn(
            `[Monicon] Icon "${prefix}:${name}" was not found, skipping it.`
          );
          return [];
        }

        return [icon];
      });
    })
  );

  return results.flat();
};

/**
 * Get the icons from the loaders
 * @param config - The config
 * @returns The loaded icons
 */
const getLoaderIcons = async (config: Required<MoniconConfig>) => {
  const loaders = Object.entries(config.loaders);

  const loadedIcons: Record<string, Icon> = {};

  for (const [loaderName, loader] of loaders) {
    const loaderResult = await loader();

    for (const [iconName, svg] of Object.entries(loaderResult)) {
      const icon = transformIcon(svg);

      const svgAsHtml = createSvg(icon);

      const name = `${loaderName}:${iconName}`;

      loadedIcons[name] = { ...icon, name, svg: svgAsHtml };
    }
  }

  return Object.values(loadedIcons);
};

const fetchCollectionIcons = async (config: Required<MoniconConfig>) => {
  // TODO: write to file system for caching. Request iconify last modified date and compare with the local file. If it's newer, fetch the new icons.
  const iconSets = await Promise.all(
    Array.from(new Set(config.collections)).map(async (prefix) => {
      const iconSet = await fetchJson(`${ICON_SETS_URL}/${prefix}.json`);

      if (!isIconSet(iconSet)) {
        console.warn(
          `[Monicon] Unknown icon collection "${prefix}" in "collections", skipping it.`
        );
        return undefined;
      }

      return iconSet;
    })
  );

  return iconSets.flatMap((iconSet) => {
    if (!iconSet) return [];

    const names = [
      ...Object.keys(iconSet.icons),
      ...Object.keys(iconSet.aliases ?? {}),
    ];

    return names.flatMap((name) => iconFromIconSet(iconSet, name) ?? []);
  });
};

/**
 * Generate icon files
 * @param config - The config
 * @param configModified - Whether the config has been modified
 * @returns The generated icons
 */
export const generateIcons = async (config: Required<MoniconConfig>) => {
  const [fetchedIcons, collectionIcons, loaderIcons] = await Promise.all([
    fetchIcons(config.icons),
    fetchCollectionIcons(config),
    getLoaderIcons(config),
  ]);

  const allIcons = [...fetchedIcons, ...loaderIcons, ...collectionIcons];

  const uniqueIcons = new Map<string, Icon>();

  allIcons.forEach((icon) => uniqueIcons.set(icon.name, icon));

  return Array.from(uniqueIcons.values());
};
