import type { PluginHookName } from "../../domain/errors/plugin-error";
import type { Icon } from "../../domain/icon";
import type { MoniconLogger } from "./logger";

export type { PluginHookName };

export type MoniconPluginPayload = {
  icons: Icon[];
};

type MaybePromise<T> = Promise<T> | T;

export type MoniconPluginFile = {
  path: string;
  content: string;
};

export type MoniconPluginContext<T = any> = T & {
  configUpdated: boolean;
  configFilePath: string;
  logger: MoniconLogger;
};

export type MoniconPluginLoadContext = MoniconPluginContext<{
  plugins: string[];
}>;

export type MoniconPluginGenerateContext = MoniconPluginContext<{
  icons: Icon[];
}>;

export type MoniconPluginWriteFilesContext = MoniconPluginContext<{
  files: MoniconPluginFile[];
}>;

export type MoniconPlugin<T = any> = (opts: T) => (
  payload: MoniconPluginPayload,
) => {
  name: string;
  generate: (
    context: MoniconPluginGenerateContext,
  ) => MaybePromise<MoniconPluginFile[]>;
  onPluginsLoad?: (context: MoniconPluginLoadContext) => MaybePromise<void>;
  beforeGenerate?: (
    context: MoniconPluginGenerateContext,
  ) => MaybePromise<void>;
  afterGenerate?: (context: MoniconPluginGenerateContext) => MaybePromise<void>;
  beforeWriteFiles?: (
    context: MoniconPluginWriteFilesContext,
  ) => MaybePromise<void>;
  afterWriteFiles?: (
    context: MoniconPluginWriteFilesContext,
  ) => MaybePromise<void>;
};

export type MoniconPluginFunction = Awaited<ReturnType<MoniconPlugin>>;

export type MoniconPluginInstance = Awaited<ReturnType<MoniconPluginFunction>>;
