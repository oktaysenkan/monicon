import { Schema } from "effect";
import { describeCause } from "./describe-cause";
import { printAsError } from "./print-as-error";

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
export class PluginError extends Schema.TaggedError<PluginError>()(
  "PluginError",
  {
    plugin: Schema.String,
    hook: Schema.Literals(pluginHookNames),
    cause: Schema.Unknown,
  },
) {
  static {
    printAsError(this);
  }

  override message = `The "${this.plugin}" plugin failed in "${this.hook}". ${describeCause(this.cause)}`;
}
