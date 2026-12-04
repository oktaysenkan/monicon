import type { PluginOption } from "vite";
import { bootstrap, MoniconConfig } from "@monicon/core";
import { Result } from "better-result";

export const monicon = (config?: MoniconConfig): PluginOption => {
  let bootstrapPromise: Promise<void> | null = null;

  const start = (watchMode: boolean) => {
    if (!bootstrapPromise) {
      const isWatching = watchMode || process.env.NODE_ENV === "development";

      bootstrapPromise = bootstrap({ watch: isWatching, ...config });
    }

    return bootstrapPromise;
  };

  return {
    name: "vite-monicon",
    enforce: "pre",
    buildStart() {
      void Result.tryPromise(() => start(Boolean(this?.meta?.watchMode)));
    },
    async resolveId() {
      await start(Boolean(this?.meta?.watchMode));

      return null;
    },
  };
};

export default monicon;
