import type { IconifyJSON } from "@iconify/types";
import { Context, type Effect } from "effect";
import type { IconSetFetchError } from "../../domain/errors/icon-set-fetch-error";

/** Where Iconify icon sets come from. `null` means an unknown collection. */
export class IconSets extends Context.Service<
  IconSets,
  {
    /** Fetch the icon set of `prefix` with the given icon names. */
    readonly fetchIconSet: (
      prefix: string,
      names: ReadonlyArray<string>,
    ) => Effect.Effect<IconifyJSON | null, IconSetFetchError>;
    /** Fetch the full icon set of a collection. */
    readonly fetchCollection: (
      prefix: string,
    ) => Effect.Effect<IconifyJSON | null, IconSetFetchError>;
  }
>()("@monicon/core/IconSets") {}
