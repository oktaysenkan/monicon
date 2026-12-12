import type { IntermediateConfigT } from "metro-config";
import { bootstrap, MoniconConfig } from "@monicon/core";

const isDevelopmentMode = () => process.env.NODE_ENV === "development";

export const withMonicon = (
  metroConfig: IntermediateConfigT,
  config?: MoniconConfig,
): IntermediateConfigT => {
  bootstrap({
    ...(isDevelopmentMode() ? { watch: true } : {}),
    ...config,
  }).catch((error: unknown) => {
    console.error("[Monicon] Failed to generate icons.", error);
  });

  return metroConfig;
};
