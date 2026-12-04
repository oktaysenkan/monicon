import { MoniconConfig, bootstrap } from "@monicon/core";
import { Result } from "better-result";
import { Compiler } from "webpack";

const pluginName = "webpack-monicon";

export class MoniconPlugin {
  name = pluginName;

  private readonly config: MoniconConfig = {};
  private bootstrapPromise: Promise<void> | null = null;

  constructor(config?: MoniconConfig) {
    this.config = config ?? {};
  }

  apply(compiler: Compiler) {
    const watch = compiler.options.watch === true;

    compiler.hooks.beforeCompile.tapPromise("MoniconWebpackPlugin", async () => {
      const pending = (this.bootstrapPromise ??= bootstrap({
        watch,
        ...this.config,
      }));

      const result = await Result.tryPromise(() => pending);

      if (result.isErr()) {
        this.bootstrapPromise = null;
        throw result.error.cause;
      }
    });
  }
}

export default MoniconPlugin;
