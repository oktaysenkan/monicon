import type { PluginOption } from "vite";
import {
  createIntegration,
  MoniconConfig,
  type MoniconHandle,
} from "@monicon/core";

export const monicon = (config?: MoniconConfig): PluginOption => {
  const integration = createIntegration(config);

  let started: Promise<MoniconHandle> | null = null;
  let isDevServer = false;

  // Keep the first start, failed or not: `resolveId` reports its error on every call
  const start = (watchMode: boolean) => {
    const watch = watchMode || process.env.NODE_ENV === "development";

    return (started ??= integration.start({ watch }));
  };

  return {
    name: "vite-monicon",
    enforce: "pre",
    configResolved(resolvedConfig: { command: string }) {
      isDevServer = resolvedConfig.command === "serve";
    },
    buildStart() {
      start(Boolean(this?.meta?.watchMode)).catch(() => undefined);
    },
    async resolveId() {
      await start(Boolean(this?.meta?.watchMode));

      return null;
    },
    // A dev server closes its bundle once, when it shuts down; a watch build closes it after every
    // build and closes the watcher when it ends
    async closeBundle() {
      if (isDevServer || !this?.meta?.watchMode) await integration.stop();
    },
    async closeWatcher() {
      await integration.stop();
    },
  };
};

export default monicon;
