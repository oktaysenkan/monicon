import { Result } from "effect";
import * as _ from "radashi";
import { Content, Loader, LoaderContext, LoaderResult } from "./types";
import { isValidSvg, tryPromise } from "./utils";

export type RemoteCollectionLoaderOptions = Record<
  string,
  | string
  | {
      url: string;
      options?: RequestInit;
    }
>;

const loadSvg = async (
  { fetch, logger }: LoaderContext,
  url: string,
  options: RequestInit | undefined
) => {
  const request = await tryPromise(() => fetch(url, options));

  if (Result.isFailure(request)) {
    logger.warn(`Request to "${url}" failed.`);
    return;
  }

  const response = request.success;

  if (!response.ok) {
    logger.warn(`Request to "${url}" failed with status ${response.status}.`);
    return;
  }

  const read = await tryPromise(() => response.text());

  if (Result.isFailure(read)) {
    logger.warn(`Unable to parse response from "${url}".`);
    return;
  }

  const content = read.success;

  if (!isValidSvg(content)) {
    logger.warn(`The response from "${url}" is not a valid SVG.`);
    return;
  }

  return content;
};

export const loadRemoteCollection: Loader<RemoteCollectionLoaderOptions> =
  (input) => async (context) => {
    const asArray = await Promise.all(
      Object.entries(input).map(async ([key, value]) => {
        const url = typeof value === "string" ? value : value.url;

        const options = typeof value === "string" ? undefined : value.options;

        const content = await loadSvg(context, url, options);

        return content === undefined ? undefined : ({ name: key, content } as Content);
      })
    );

    const asArrayFiltered = asArray.filter((item) => !!item) as Content[];

    const asObject = _.objectify(
      asArrayFiltered,
      (item) => item.name,
      (item) => item.content
    );

    return asObject satisfies LoaderResult;
  };
