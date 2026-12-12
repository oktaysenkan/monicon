#!/usr/bin/env node

import pkg from "../package.json" assert { type: "json" };
import cac from "cac";
import { bootstrap, isMoniconError } from "@monicon/core";
import { add, type AddOptions } from "./add";

const cli = cac("monicon");

/** Print why the command failed and exit with code 1. */
const exitWithError = (error: unknown) => {
  if (isMoniconError(error)) console.error(`[Monicon] ${error.message}`);
  else console.error("[Monicon] Failed to generate icons.", error);

  process.exit(1);
};

cli.command("").action(() => cli.outputHelp());

cli
  .command("generate", "Generate icons")
  .option("-w, --watch", "Watch for changes")
  .action(async (options: { watch?: boolean }) => {
    const watch = Boolean(options.watch);

    const starting = bootstrap({ watch, configFile: "required" });

    if (watch) {
      // Ctrl+C, or a process manager stopping the CLI. Also during the first generation: stop()
      // then waits for it to settle
      const stop = async () => {
        const handle = await starting.catch(() => null);

        await handle?.stop();
        process.exit(0);
      };

      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
    }

    await starting.catch(exitWithError);
  });

cli
  .command("add [...icons]", "Add icons to the project, without a config file")
  .option(
    "-f, --format <format>",
    "react, native, qwik, vue, svelte or svg; picked from package.json when omitted",
  )
  .option("-o, --output <path>", "Where to write the icons", {
    default: "src/components/icons",
  })
  .example("monicon add mdi:home lucide:check")
  .example("monicon add mdi:home --format vue --output src/icons")
  .action((icons: string[], options: AddOptions) =>
    add(icons, options).catch(exitWithError),
  );

cli.version(pkg.version);
cli.help();
cli.parse();
