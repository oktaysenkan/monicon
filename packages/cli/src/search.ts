import { searchIcons } from "@monicon/core";

export type SearchOptions = {
  prefix?: string | number;
  /** A number, unless cac couldn't read the value as one */
  limit: number | string;
};

/**
 * Print the names of the icons that match, one per line and nothing else, so they can be piped.
 * Sets the exit code to 1 when none does.
 */
export const search = async (words: string[], options: SearchOptions) => {
  const query = words.join(" ").trim();

  if (!query) {
    console.error(
      "[Monicon] Name what to search for, for example: monicon search home",
    );
    process.exitCode = 1;
    return;
  }

  const limit = Number(options.limit);

  if (!Number.isInteger(limit) || limit < 1) {
    console.error(
      `[Monicon] --limit must be a positive whole number, not "${options.limit}".`,
    );
    process.exitCode = 1;
    return;
  }

  const icons = await searchIcons(query, {
    prefix: options.prefix === undefined ? undefined : String(options.prefix),
    limit,
  });

  if (icons.length === 0) {
    console.error(`[Monicon] No icons match "${query}".`);
    process.exitCode = 1;
    return;
  }

  console.log(icons.join("\n"));
};
