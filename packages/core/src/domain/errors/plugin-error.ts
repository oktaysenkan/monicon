import { describeCause } from "./describe-cause";
import { MoniconErrorClass } from "./monicon-error-class";

/** The hooks of a plugin, in the order a generation calls them. */
export const pluginHookNames = [
  "onPluginsLoad",
  "beforeGenerate",
  "generate",
  "afterGenerate",
  "beforeWriteFiles",
  "afterWriteFiles",
] as const;

export type PluginHookName = (typeof pluginHookNames)[number];

/** A plugin hook threw or rejected. */
export class PluginError extends MoniconErrorClass("PluginError")<{
  readonly plugin: string;
  readonly hook: PluginHookName;
  readonly cause: unknown;
}> {
  override get message() {
    return `The "${this.plugin}" plugin failed in "${this.hook}". ${describeCause(this.cause)}`;
  }
}
