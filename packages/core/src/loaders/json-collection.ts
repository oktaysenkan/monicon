import { Result } from "effect";
import { Loader, LoaderResult } from "./types";
import { isValidSvg, tryPromise } from "./utils";

export type JSONCollectionLoaderOptions =
  | string
  | {
      url: string;
      options?: RequestInit;
    };

export const loadJSONCollection: Loader<JSONCollectionLoaderOptions> =
  (input) =>
  async ({ fetch, logger }) => {
    const url = typeof input === "string" ? input : input.url;

    const options = typeof input === "string" ? undefined : input.options;

    const request = await tryPromise(() => fetch(url, options));

    if (Result.isFailure(request)) {
      logger.warn(`Request to "${url}" failed.`);
      return {};
    }

    const response = request.success;

    if (!response.ok) {
      logger.warn(`Request to "${url}" failed with status ${response.status}.`);
      return {};
    }

    const parsed = await tryPromise((): Promise<LoaderResult> => response.json());

    if (Result.isFailure(parsed)) {
      logger.warn(`Unable to parse response from "${url}".`);
      return {};
    }

    const content = parsed.success;

    Object.entries(content).forEach(([key, value]) => {
      if (!isValidSvg(value)) {
        logger.warn(`The response from "${url}" is not a valid SVG.`);
        delete content[key];
      }
    });

    return content satisfies LoaderResult;
  };
