import { Context } from "effect";
import type { MoniconNetworkOptions } from "../../types";

/** The `network` option of the generation running; adapters read it for each request. */
export const NetworkOptions = Context.Reference<MoniconNetworkOptions>(
  "@monicon/core/NetworkOptions",
  {
    defaultValue: () => ({}),
  },
);
