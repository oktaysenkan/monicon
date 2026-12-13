import { createIntegration, MoniconConfig } from "@monicon/core";
import type { Plugin } from "esbuild";

export const monicon = (options?: MoniconConfig): Plugin => {
  return {
    name: "esbuild-monicon",
    setup(build) {
      const integration = createIntegration(options);

      // A failed start fails the build; the next rebuild tries again
      build.onStart(async () => {
        await integration.start();
      });

      // esbuild added onDispose after 0.17.0
      build.onDispose?.(() => {
        void integration.stop();
      });
    },
  };
};

export default monicon;
