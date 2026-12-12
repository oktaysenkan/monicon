import { Predicate } from "effect";
import type { ConfigFileNotFoundError } from "../domain/errors/config-file-not-found-error";
import type { ConfigLoadError } from "../domain/errors/config-load-error";
import type { FileWriteError } from "../domain/errors/file-write-error";
import type { IconSetFetchError } from "../domain/errors/icon-set-fetch-error";
import type { InvalidConfigError } from "../domain/errors/invalid-config-error";
import type { InvalidIconNameError } from "../domain/errors/invalid-icon-name-error";
import type { LoaderError } from "../domain/errors/loader-error";
import type {
  PluginError,
  PluginHookName,
} from "../domain/errors/plugin-error";

type Named<Name extends string, Fields = {}> = Error & {
  name: Name;
  _tag: Name;
} & Fields;

/**
 * An error that stopped a generation. `name` and `_tag` are equal and stable: check them to tell
 * the errors apart. The original error, if any, is the `cause`.
 */
export type MoniconError =
  /** An entry of `icons` isn't "prefix:name" */
  | Named<"InvalidIconNameError", { input: string }>
  /** The config doesn't have the right shape; `path` is where ("icons.1"), `reason` what is wrong */
  | Named<"InvalidConfigError", { path: string; reason: string }>
  /** `configFile` is `"required"` and no config file exists */
  | Named<"ConfigFileNotFoundError">
  /** The config file exists but can't be loaded */
  | Named<"ConfigLoadError", { filepath: string }>
  /** An Iconify request still failed after its retries; `status` is `null` without a response */
  | Named<"IconSetFetchError", { url: string; status: number | null }>
  /** A loader threw or rejected */
  | Named<"LoaderError", { loader: string }>
  /** A plugin hook threw or rejected */
  | Named<"PluginError", { plugin: string; hook: PluginHookName }>
  /** Writing a generated file failed */
  | Named<"FileWriteError", { path: string }>;

// A record rather than a list, so a name missing here fails to compile
const moniconErrorNames: Record<MoniconError["name"], true> = {
  InvalidIconNameError: true,
  InvalidConfigError: true,
  ConfigFileNotFoundError: true,
  ConfigLoadError: true,
  IconSetFetchError: true,
  LoaderError: true,
  PluginError: true,
  FileWriteError: true,
};

const isError = (value: unknown): value is Error =>
  Object.prototype.toString.call(value) === "[object Error]";

/**
 * Whether a value is an error that Monicon produced: an `Error` whose `name`
 * is one of Monicon's and equals its `_tag`. It doesn't use `instanceof`, so
 * it works whichever copy of Monicon, or whichever realm, created the error.
 */
export const isMoniconError = (value: unknown): value is MoniconError =>
  isError(value) &&
  Object.hasOwn(moniconErrorNames, value.name) &&
  Predicate.hasProperty(value, "_tag") &&
  value._tag === value.name;

// Fails to compile when an engine error drifts from its public shape. `name`
// is left out: Effect types it as `string`, and it equals `_tag` at runtime.
type MatchesPublicShape<E extends { _tag: string }> = [E] extends [
  Omit<Extract<MoniconError, { _tag: E["_tag"] }>, "name">,
]
  ? true
  : false;
type Assert<T extends true> = T;
type _EngineErrorsMatchTheirPublicShape = [
  Assert<MatchesPublicShape<InvalidIconNameError>>,
  Assert<MatchesPublicShape<InvalidConfigError>>,
  Assert<MatchesPublicShape<ConfigFileNotFoundError>>,
  Assert<MatchesPublicShape<ConfigLoadError>>,
  Assert<MatchesPublicShape<IconSetFetchError>>,
  Assert<MatchesPublicShape<LoaderError>>,
  Assert<MatchesPublicShape<PluginError>>,
  Assert<MatchesPublicShape<FileWriteError>>,
];
