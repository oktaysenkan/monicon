import { defineNuxtModule } from "@nuxt/kit";
import { bootstrap, MoniconConfig, type MoniconHandle } from "@monicon/core";

const defaultOptions: MoniconConfig = {
  icons: [],
};

export default defineNuxtModule<MoniconConfig>({
  meta: {
    name: "nuxt-monicon",
    configKey: "monicon",
  },
  defaults: defaultOptions,
  async setup(options, nuxt) {
    const handles: MoniconHandle[] = [];

    // As in 2.x, every build generates the icons; errors propagate to Nuxt
    nuxt.hook("build:before", async () => {
      handles.push(await bootstrap({ watch: nuxt.options.dev, ...options }));
    });

    nuxt.hook("close", async () => {
      await Promise.all(handles.map((handle) => handle.stop()));
    });
  },
});
