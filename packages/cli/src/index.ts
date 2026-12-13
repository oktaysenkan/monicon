#!/usr/bin/env node

import pkg from "../package.json" with { type: "json" };
import cac from "cac";
import { bootstrap, isMoniconError } from "@monicon/core";
import { add, type AddOptions } from "./add";
import { search, type SearchOptions } from "./search";

const cli = cac("monicon");

/** Print why the command failed and exit with code 1; `failure` says what failed, for an error that isn't Monicon's. */
const exitWithError =
  (failure = "Failed to generate icons.") =>
  (error: unknown) => {
    if (isMoniconError(error)) console.error(`[Monicon] ${error.message}`);
    else console.error(`[Monicon] ${failure}`, error);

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

    await starting.catch(exitWithError());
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
    add(icons, options).catch(exitWithError()),
  );

cli
  .command("search [...query]", "Search Iconify for icon names")
  .option("-p, --prefix <prefix>", "Search only this collection, such as mdi")
  .option("-l, --limit <limit>", "The most icons to print", { default: 32 })
  .example("monicon search home")
  .example("monicon search arrow left --prefix lucide --limit 10")
  .action((query: string[], options: SearchOptions) =>
    search(query, options).catch(exitWithError("Failed to search icons.")),
  );

cli.version(pkg.version);
cli.help();

// cac throws from parse() on a usage error, such as an argument no command takes
Promise.resolve()
  .then(() => cli.parse())
  .catch((error: unknown) => {
    console.error(
      `[Monicon] ${error instanceof Error ? error.message : String(error)}. Run \`monicon --help\` for usage.`,
    );
    process.exit(1);
  });
