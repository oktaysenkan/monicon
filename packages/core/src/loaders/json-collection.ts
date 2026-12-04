import { Result } from "better-result";
import { Loader, LoaderResult } from "./types";
import { isValidSvg } from "./utils";

export type JSONCollectionLoaderOptions =
  | string
  | {
      url: string;
      options?: RequestInit;
    };

export const loadJSONCollection: Loader<JSONCollectionLoaderOptions> =
  (input) => async () => {
    const url = typeof input === "string" ? input : input.url;

    const options = typeof input === "string" ? undefined : input.options;

    const response = await Result.tryPromise(() => fetch(url, options));

    if (response.isErr()) {
      console.warn(`[Monicon] Request to "${url}" failed.`);
      return {};
    }

    if (!response.value.ok) {
      console.warn(
        `[Monicon] Request to "${url}" failed with status ${response.value.status}.`
      );
      return {};
    }

    const content = await Result.tryPromise<LoaderResult>(() =>
      response.value.json()
    );

    if (content.isErr()) {
      console.warn(`[Monicon] Unable to parse response from "${url}".`);
      return {};
    }

    Object.entries(content.value).forEach(([key, value]) => {
      if (!isValidSvg(value)) {
        console.warn(
          `[Monicon] The response from "${url}" is not a valid SVG.`
        );
        delete content.value[key];
      }
    });

    return content.value satisfies LoaderResult;
  };
