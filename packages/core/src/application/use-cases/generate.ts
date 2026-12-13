import { Effect, type FileSystem, type Path } from "effect";
import { type Issue, issueMessage } from "../../domain/issue";
import type { IconSets } from "../ports/icon-sets";
import type { LoaderFunction } from "../ports/loader";
import type { LoaderFetch } from "../ports/loader-fetch";
import type { MoniconPluginFile, MoniconPluginFunction } from "../ports/plugin";
import { collectIcons, type CollectIconsError } from "./collect-icons";
import { runPlugins, type RunPluginsError } from "./run-plugins";

export type GenerateInput = {
  readonly icons: ReadonlyArray<string>;
  readonly collections: ReadonlyArray<string>;
  readonly loaders: Readonly<Record<string, LoaderFunction>>;
  readonly plugins: ReadonlyArray<MoniconPluginFunction>;
  readonly configFilePath: string;
  readonly configUpdated: boolean;
};

export type Generation = {
  readonly files: MoniconPluginFile[];
  readonly issues: Issue[];
};

export type GenerateError = CollectIconsError | RunPluginsError;

/** The services a generation needs */
export type GenerateServices =
  | IconSets
  | LoaderFetch
  | FileSystem.FileSystem
  | Path.Path;

/**
 * One generation: collect the icons, warn about the ones that were skipped, then run the plugins
 * and write their files. Interruption stops it before `beforeWriteFiles` (see run plugins).
 */
export const generate = Effect.fn("generate")(function* (
  input: GenerateInput,
): Effect.fn.Return<Generation, GenerateError, GenerateServices> {
  const { icons, issues } = yield* collectIcons(input);

  yield* Effect.forEach(
    issues,
    (issue) => Effect.logWarning(issueMessage(issue)),
    { discard: true },
  );

  const files = yield* runPlugins({ ...input, icons });

  return { files, issues };
});
