import type { IntermediateConfigT } from "metro-config";
import { bootstrap, MoniconConfig } from "@monicon/core";
import { Result } from "better-result";

const isDevelopmentMode = () => process.env.NODE_ENV === "development";

export const withMonicon = (
  metroConfig: IntermediateConfigT,
  config?: MoniconConfig
): IntermediateConfigT => {
  const generate = async () => {
    const result = await Result.tryPromise(() =>
      bootstrap({
        ...(isDevelopmentMode() ? { watch: true } : {}),
        ...config,
      })
    );

    if (result.isErr()) {
      console.error("[Monicon] Failed to generate icons.", result.error.cause);
    }
  };

  void generate();

  return metroConfig;
};
