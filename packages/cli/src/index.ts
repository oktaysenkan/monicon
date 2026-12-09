#!/usr/bin/env node

import pkg from "../package.json" assert { type: "json" };
import cac from "cac";
import { bootstrap, isMoniconError } from "@monicon/core";

const cli = cac("monicon");

cli.command("").action(() => cli.outputHelp());

cli
  .command("generate", "Generate icons")
  .option("-w, --watch", "Watch for changes")
  .action(async (options: { watch?: boolean }) => {
    const watch = Boolean(options.watch);

    const starting = bootstrap({ watch, requireConfigFile: true });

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

    await starting.catch((error: unknown) => {
      if (isMoniconError(error)) console.error(`[Monicon] ${error.message}`);
      else console.error("[Monicon] Failed to generate icons.", error);

      process.exit(1);
    });
  });

cli.version(pkg.version);
cli.help();
cli.parse();
