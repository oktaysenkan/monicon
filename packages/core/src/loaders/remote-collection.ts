import { Result } from "better-result";
import * as _ from "radashi";
import { Content, Loader, LoaderResult } from "./types";
import { isValidSvg } from "./utils";

export type RemoteCollectionLoaderOptions = Record<
  string,
  | string
  | {
      url: string;
      options?: RequestInit;
    }
>;

export const loadRemoteCollection: Loader<RemoteCollectionLoaderOptions> =
  (input) => async () => {
    const asArray = await Promise.all(
      Object.entries(input).map(async ([key, value]) => {
        const url = typeof value === "string" ? value : value.url;

        const options = typeof value === "string" ? undefined : value.options;

        const response = await Result.tryPromise(() => fetch(url, options));

        if (response.isErr()) {
          console.warn(`[Monicon] Request to "${url}" failed.`);
          return;
        }

        if (!response.value.ok) {
          console.warn(
            `[Monicon] Request to "${url}" failed with status ${response.value.status}.`
          );
          return;
        }

        const content = await Result.tryPromise(() => response.value.text());

        if (content.isErr()) {
          console.warn(`[Monicon] Unable to parse response from "${url}".`);
          return;
        }

        if (!isValidSvg(content.value)) {
          console.warn(
            `[Monicon] The response from "${url}" is not a valid SVG.`
          );
          return;
        }

        return { name: key, content: content.value } as Content;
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
