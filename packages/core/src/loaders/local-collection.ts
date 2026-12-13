import { Array as Arr, Effect, Predicate, Record, Result } from "effect";
import { glob } from "glob";
import path from "path";
import slugify from "slugify";
import * as fs from "fs";
import type { Loader } from "./types";
import { isValidSvg } from "./utils";

export type LocalCollectionLoaderOptions =
  | string
  | {
      directory: string;
    };

export const loadLocalCollection: Loader<LocalCollectionLoaderOptions> =
  (input) =>
  ({ logger }) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const directory = Predicate.isString(input) ? input : input.directory;

        if (!directory)
          return yield* Effect.fail(new Error("directory is required"));

        const directoryAbsolutePath = path.resolve(directory);

        const relativePaths = glob
          .sync("**/*.svg", { cwd: directoryAbsolutePath, posix: true, fs })
          .sort();

        if (!relativePaths.length) {
          logger.warn(`No files were found in the directory "${directory}".`);
        }

        const icons = Arr.filterMap(relativePaths, (relativePath) => {
          const filePath = path.join(directoryAbsolutePath, relativePath);

          const read = Result.try(() => fs.readFileSync(filePath, "utf-8"));

          if (Result.isFailure(read)) {
            logger.warn(
              `The file "${filePath}" was not found. This file might not exist, or the required icon file might not be in the correct format.`,
            );
            return Result.failVoid;
          }

          const content = read.success;

          if (!isValidSvg(content)) {
            logger.warn(`The file "${filePath}" is not a valid SVG.`);
            return Result.failVoid;
          }

          const name = relativePath
            .slice(0, -".svg".length)
            .split("/")
            .map((segment) => slugify(segment.trim(), { lower: true }))
            .join("/");

          return Result.succeed([name, content] as const);
        });

        return Record.fromEntries(icons);
      }),
    );
