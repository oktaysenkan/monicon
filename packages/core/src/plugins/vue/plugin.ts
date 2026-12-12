import { Eta } from "eta";
import * as prettier from "prettier";
import { MoniconPlugin } from "../types";
import templates from "./templates";
import { generic, GenericPluginOptions } from "../generic";
import {
  ComponentNameOptions,
  getComponentName,
} from "../helpers/component-name";
import { injectProps } from "../helpers/props";

export type VuePluginOptionsInternal = ComponentNameOptions & {
  template?: "js" | "ts";
};

export type VuePluginOptions = GenericPluginOptions<VuePluginOptionsInternal>;

/**
 * Render `<style>` elements, which Vue ignores in templates, as `<component is="style">`
 */
const escapeVueStyle = (svg: string) =>
  svg
    .replace(/<style\b/g, '<component is="style"')
    .replace(/<\/style>/g, "</component>");

/**
 * Vue plugin to generate icon files
 * @param options - The options for the plugin
 */
export const vue: MoniconPlugin<VuePluginOptions> = (_options) =>
  generic({
    name: "monicon-vue-plugin",
    extension: "vue",
    content: async (icon) => {
      const options: VuePluginOptions = {
        suffix: "Icon",
        template: "ts",
        outputPath: "src/components/icons",
        ..._options,
      };

      const eta = new Eta({ autoEscape: false });

      const componentName = getComponentName(icon, options);

      const fileFormat = options?.template ?? "ts";

      const template = templates[fileFormat];

      const fileContent = eta.renderString(template, {
        name: componentName,
        code: escapeVueStyle(icon.svg),
        height: icon.height,
        width: icon.width,
      });

      const fileContentWithProps = injectProps(fileContent, 'v-bind="props"');

      const formattedCode = await prettier.format(fileContentWithProps, {
        parser: "vue",
      });

      return formattedCode;
    },
    ..._options,
  });
