import { Effect, Layer } from "effect";
import { IconSets } from "../application/ports/icon-sets";
import { NetworkOptions } from "../application/ports/network-options";
import * as GlobalFetch from "../infrastructure/http/global-fetch";
import * as IconifyIconSets from "../infrastructure/iconify/iconify-icon-sets";
import type { MoniconNetworkOptions } from "../types";

export type SearchIconsOptions = {
  /** Search only this collection, such as "mdi" */
  prefix?: string;
  /** The most icons to resolve to. Default 32. */
  limit?: number;
  /** Retries and timeout of the request, as in the config */
  network?: MoniconNetworkOptions;
};

/** Iconify over the global `fetch` */
const IconSetsLive = IconifyIconSets.layer.pipe(
  Layer.provide(GlobalFetch.layer),
);

/**
 * Search Iconify for icons. Doesn't read the config file.
 * @param query - What to look for, such as "home"
 * @returns The names of the icons that match ("mdi:home"), the best matches first; an empty array
 * when none does. Rejects with `IconSetFetchError` when Iconify can't be reached.
 */
export const searchIcons = (
  query: string,
  options?: SearchIconsOptions,
): Promise<string[]> =>
  Effect.runPromise(
    IconSets.use((iconSets) =>
      iconSets.searchIcons(query, {
        prefix: options?.prefix,
        limit: options?.limit ?? 32,
      }),
    ).pipe(
      Effect.map((icons) => [...icons]),
      Effect.provideService(NetworkOptions, options?.network ?? {}),
      Effect.provide(IconSetsLive),
    ),
  );
