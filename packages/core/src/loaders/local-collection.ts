import { Result } from "effect";
import { glob } from "glob";
import path from "path";
import * as _ from "radashi";
import slugify from "slugify";
import * as fs from "fs";
import { Content, Loader, LoaderResult } from "./types";
import { isValidSvg } from "./utils";

export type LocalCollectionLoaderOptions =
  | string
  | {
      directory: string;
    };

export const loadLocalCollection: Loader<LocalCollectionLoaderOptions> =
  (input) =>
  ({ logger }) => {
    const directory = typeof input === "string" ? input : input.directory;

    if (!directory) throw new Error("directory is required");

    const directoryAbsolutePath = path.resolve(directory);

    const relativePaths = glob
      .sync("**/*.svg", { cwd: directoryAbsolutePath, posix: true, fs })
      .sort();

    if (!relativePaths.length) {
      logger.warn(`No files were found in the directory "${directory}".`);
    }

    const files = relativePaths.map((relativePath) => {
      const filePath = path.join(directoryAbsolutePath, relativePath);

      const read = Result.try(() => fs.readFileSync(filePath, "utf-8"));

      if (Result.isFailure(read)) {
        logger.warn(
          `The file "${filePath}" was not found. This file might not exist, or the required icon file might not be in the correct format.`
        );
        return;
      }

      const content = read.success;

      if (!isValidSvg(content)) {
        logger.warn(`The file "${filePath}" is not a valid SVG.`);
        return;
      }

      const name = relativePath
        .slice(0, -".svg".length)
        .split("/")
        .map((segment) => slugify(segment.trim(), { lower: true }))
        .join("/");

      return { name, content } as Content;
    });

    const filesFiltered = files.filter((item) => !!item) as Content[];

    const asObject = _.objectify(
      filesFiltered,
      (item) => item.name,
      (item) => item.content
    );

    return asObject satisfies LoaderResult;
  };
