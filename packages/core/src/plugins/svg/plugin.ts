import { MoniconPlugin } from "../types";
import { createPlugin, CreatePluginOptions } from "../create-plugin";

type SvgPluginOptions = CreatePluginOptions;

/**
 * SVG plugin to generate icon files
 * @param options - The options for the plugin
 */
export const svg: MoniconPlugin<SvgPluginOptions> = (options) =>
  createPlugin({
    name: "monicon-svg-plugin",
    content: (icon) => icon.svg,
    ...options,
  });
