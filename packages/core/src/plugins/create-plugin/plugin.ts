import path from "path";
import slugify from "slugify";
import type { Icon } from "../../types";
import type {
  MoniconPlugin,
  MoniconPluginFile,
  MoniconPluginGenerateContext,
  MoniconPluginInstance,
} from "../types";

slugify.extend({ ":": "/" });

export type FileCreationOptions = {
  outputPath?: ((icon: Icon) => string | undefined) | string;
  fileName?: ((icon: Icon) => string | undefined) | string;
  extension?: ((icon: Icon) => string | undefined) | string;
  content?: ((icon: Icon) => string | Promise<string>) | string;
};

type HasRequiredKey<T extends object> = {} extends T ? false : true;

type NormalizeOptions<T extends object> =
  HasRequiredKey<T> extends true ? T : T | void;

export type CreatePluginOptions<T extends object = object> = NormalizeOptions<
  Partial<MoniconPluginInstance> & FileCreationOptions & T
>;

/** @deprecated Renamed to `CreatePluginOptions`. */
export type GenericPluginOptions<T extends object = object> =
  CreatePluginOptions<T>;

/**
 * Get the relative file path for the icon eg: `mdi:home` -> `mdi/home`
 * @param icon - The icon to get the file path for
 * @returns The file path for the icon
 */
export const getIconFilePath = (icon: Icon) =>
  slugify(icon.name, { lower: true, remove: /:/g });

/**
 * Get the file name for the icon
 * @param icon - The icon to get the file name for
 * @param options - The options for the plugin
 * @returns The file name for the icon
 */
const getFileName = (icon: Icon, options: CreatePluginOptions) => {
  const defaultFileName = getIconFilePath(icon);

  const fileName =
    typeof options?.fileName === "function"
      ? (options.fileName(icon) ?? defaultFileName)
      : (options?.fileName ?? defaultFileName);

  const extension =
    typeof options?.extension === "function"
      ? (options.extension(icon) ?? "svg")
      : (options?.extension ?? "svg");

  return `${fileName}.${extension}`;
};

/**
 * Get the output path for the icon
 * @param icon - The icon to get the output path for
 * @param options - The options for the plugin
 * @returns The output path for the icon
 */
const getOutputPath = (icon: Icon, options: CreatePluginOptions) => {
  const defaultOutputPath = "src/components/icons";

  if (!options?.outputPath) {
    return defaultOutputPath;
  }

  return typeof options.outputPath === "function"
    ? (options.outputPath(icon) ?? defaultOutputPath)
    : (options.outputPath ?? defaultOutputPath);
};

/**
 * Generate icon files. An icon without content is skipped with a warning; a content function that
 * throws fails the generation.
 * @param icons - The icons to generate
 * @param options - The options for the plugin
 */
const generateIconFiles = async (
  icons: Icon[],
  options: CreatePluginOptions,
  context: MoniconPluginGenerateContext,
) => {
  const files = await Promise.all(
    icons.map(async (icon) => {
      const fileName = getFileName(icon, options);

      if (!fileName) return;

      const outputPath = getOutputPath(icon, options);

      if (!outputPath) return;

      const content =
        typeof options?.content === "function"
          ? ((await options?.content(icon)) ?? "")
          : options?.content;

      if (!content) {
        context.logger.warn(
          `No content found for icon "${icon.name}" in "${options?.name}" plugin`,
        );
        return;
      }

      const filePath = path.join(outputPath, fileName);

      const file: MoniconPluginFile = {
        path: path.resolve(filePath),
        content: content,
      };

      return file;
    }),
  );

  return files.filter((file): file is MoniconPluginFile => !!file);
};

/**
 * Create a plugin that writes one file per icon: where (`outputPath`), under which name
 * (`fileName`, `extension`) and with what `content`. Hooks passed in the options are kept.
 * @param options - The options for the plugin
 */
export const createPlugin: MoniconPlugin<CreatePluginOptions> =
  (options) => (payload) => {
    return {
      name: options?.name ?? "monicon-generic-plugin",
      async generate(context) {
        return generateIconFiles(payload.icons, this, context);
      },
      ...options,
    };
  };

/** @deprecated Renamed to `createPlugin`. */
export const generic = createPlugin;
