import { bootstrap, MoniconConfig } from "@monicon/core";

const isDevelopmentMode = () => process.env.NODE_ENV === "development";

/**
 * Starts generating the icons and returns the Metro config unchanged. Generic over the config, so
 * the config type of any Metro version passes through.
 */
export const withMonicon = <Config extends object>(
  metroConfig: Config,
  config?: MoniconConfig,
): Config => {
  bootstrap({
    ...(isDevelopmentMode() ? { watch: true } : {}),
    ...config,
  }).catch((error: unknown) => {
    console.error("[Monicon] Failed to generate icons.", error);
  });

  return metroConfig;
};
