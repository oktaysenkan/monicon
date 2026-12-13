import { Eta } from "eta";
import * as prettier from "prettier";
import { MoniconPlugin } from "../types";
import template from "./template";
import { createPlugin, CreatePluginOptions } from "../create-plugin";
import {
  ComponentNameOptions,
  getComponentName,
} from "../helpers/component-name";
import { escapeJsxText } from "../helpers/markup";
import { injectProps } from "../helpers/props";

type QwikPluginOptionsInternal = ComponentNameOptions;

export type QwikPluginOptions = CreatePluginOptions<QwikPluginOptionsInternal>;

/**
 * Qwik plugin to generate icon files
 * @param options - The options for the plugin
 */
export const qwik: MoniconPlugin<QwikPluginOptions> = (_options) =>
  createPlugin({
    name: "monicon-qwik-plugin",
    extension: "tsx",
    content: async (icon) => {
      const options: QwikPluginOptions = {
        suffix: "Icon",
        ..._options,
      };

      const eta = new Eta({ autoEscape: false });

      const componentName = getComponentName(icon, options);

      const fileContent = eta.renderString(template, {
        name: componentName,
        code: escapeJsxText(icon.svg),
        format: "tsx",
        height: icon.height,
        width: icon.width,
      });

      const fileContentWithProps = injectProps(fileContent, "{...props}");

      const formattedCode = await prettier.format(fileContentWithProps, {
        parser: "typescript",
      });

      return formattedCode;
    },
    ..._options,
  });
