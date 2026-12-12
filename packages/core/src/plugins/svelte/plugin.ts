import * as prettier from "prettier";
import { MoniconPlugin } from "../types";
import { generic, GenericPluginOptions } from "../generic";
import { ComponentNameOptions } from "../helpers/component-name";
import { escapeSvelteText } from "../helpers/markup";
import { injectProps } from "../helpers/props";

export type SveltePluginOptionsInternal = ComponentNameOptions & {
  /**
   * Generate Svelte 5 runes-mode components (`$props()`) instead of using
   * `$$restProps`. Required when `compilerOptions.runes` is enabled.
   * @default false
   */
  runes?: boolean;
};

export type SveltePluginOptions =
  GenericPluginOptions<SveltePluginOptionsInternal>;

const runesScript = `<script>
  let { ...props } = $props();
</script>

`;

/**
 * Svelte plugin to generate icon files
 * @param options - The options for the plugin
 */
export const svelte: MoniconPlugin<SveltePluginOptions> = (_options) =>
  generic({
    name: "monicon-svelte-plugin",
    extension: "svelte",
    content: async (icon) => {
      const runes = _options?.runes ?? false;

      const formattedSvg = await prettier.format(icon.svg, { parser: "html" });

      const markup = injectProps(
        escapeSvelteText(formattedSvg.trim()),
        runes ? "{...props}" : "{...$$restProps}",
      );

      return `${runes ? runesScript : ""}${markup}\n`;
    },
    ..._options,
  });
