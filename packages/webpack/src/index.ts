import {
  createIntegration,
  MoniconConfig,
  type MoniconIntegration,
} from "@monicon/core";
import { Compiler } from "webpack";

const pluginName = "webpack-monicon";

export class MoniconPlugin {
  name = pluginName;

  private readonly integration: MoniconIntegration;

  constructor(config?: MoniconConfig) {
    this.integration = createIntegration(config ?? {});
  }

  apply(compiler: Compiler) {
    const watch = compiler.options.watch === true;

    // A failed start fails the compilation; the next compilation tries again
    compiler.hooks.beforeCompile.tapPromise(
      "MoniconWebpackPlugin",
      async () => {
        await this.integration.start({ watch });
      },
    );

    compiler.hooks.shutdown?.tapPromise("MoniconWebpackPlugin", () =>
      this.integration.stop(),
    );
  }
}

export default MoniconPlugin;
