import { Eta } from "eta";
import { htmlToJsx } from "html-to-jsx-transform";
import * as prettier from "prettier";
import { MoniconPlugin } from "../types";
import templates from "./templates";
import { createPlugin, CreatePluginOptions } from "../create-plugin";
import {
  ComponentNameOptions,
  getComponentName,
} from "../helpers/component-name";
import { injectProps } from "../helpers/props";
import { convertWithProtectedText } from "../helpers/markup";

type ReactPluginOptionsInternal = ComponentNameOptions & {
  format?: "jsx" | "tsx";
};

export type ReactPluginOptions =
  CreatePluginOptions<ReactPluginOptionsInternal>;

/**
 * React plugin to generate icon files
 * @param options - The options for the plugin
 */
export const react: MoniconPlugin<ReactPluginOptions> = (_options) =>
  createPlugin({
    name: "monicon-react-plugin",
    extension: _options?.format ?? "tsx",
    content: async (icon) => {
      const options: ReactPluginOptions = {
        suffix: "Icon",
        ..._options,
      };

      const eta = new Eta({ autoEscape: false });

      const componentName = getComponentName(icon, options);

      const fileFormat = options?.format ?? "tsx";

      const reactCode = convertWithProtectedText(icon.svg, htmlToJsx);

      const templateContent = templates[fileFormat];

      const fileContent = eta.renderString(templateContent, {
        name: componentName,
        code: reactCode,
        format: fileFormat,
        height: icon.height,
        width: icon.width,
      });

      const fileContentWithProps = injectProps(fileContent, "{...props}");

      const formattedCode = await prettier.format(fileContentWithProps, {
        parser: fileFormat === "tsx" ? "typescript" : "babel",
      });

      return formattedCode;
    },
    ..._options,
  });
