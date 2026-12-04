import { bootstrap, MoniconConfig } from "@monicon/core";
import { Result } from "better-result";
import type { Plugin } from "esbuild";

export const monicon = (options?: MoniconConfig): Plugin => {
  return {
    name: "esbuild-monicon",
    setup(build) {
      let bootstrapPromise: Promise<void> | null = null;

      build.onStart(async () => {
        const pending = (bootstrapPromise ??= bootstrap(options));

        const result = await Result.tryPromise(() => pending);

        if (result.isErr()) {
          bootstrapPromise = null;
          throw result.error.cause;
        }
      });
    },
  };
};

export default monicon;
