import { Effect, Predicate, Schema, SchemaIssue } from "effect";
import type { LoaderFunction } from "../application/ports/loader";
import type { MoniconLogger } from "../application/ports/logger";
import type { MoniconPluginFunction } from "../application/ports/plugin";
import { InvalidConfigError } from "../domain/errors/invalid-config-error";

const Plugin = Schema.declare(
  (input: unknown): input is MoniconPluginFunction =>
    Predicate.isFunction(input),
  {
    expected: "a function",
  },
);

const Loader = Schema.declare(
  (input: unknown): input is LoaderFunction => Predicate.isFunction(input),
  {
    expected: "a function",
  },
);

/** A method of the logger, also when it is missing */
const Method = Schema.declare(
  (input: unknown): input is MoniconLogger["info"] =>
    Predicate.isFunction(input),
  {
    expected: "a function",
  },
).annotateKey({ messageMissingKey: "Expected a function" });

/** The config's logger. Checked with `isLogger`, a class instance keeps its class. */
const Logger = Schema.Struct({ info: Method, warn: Method, error: Method });

export const isLogger = Schema.is(Logger);

/**
 * The shape of the config file's export, of the options passed to `bootstrap()` and of their merge.
 * Unknown keys are dropped. A logger may be a class instance: its methods are read through the
 * prototype.
 */
const MoniconConfig = Schema.Struct({
  icons: Schema.optional(Schema.Array(Schema.String)).annotate({
    expected: "an array of strings",
  }),
  collections: Schema.optional(Schema.Array(Schema.String)).annotate({
    expected: "an array of strings",
  }),
  watch: Schema.optional(Schema.Boolean).annotate({ expected: "a boolean" }),
  configFile: Schema.optional(
    Schema.Literals(["optional", "required", "ignored"]),
  ).annotate({ expected: '"optional", "required" or "ignored"' }),
  plugins: Schema.optional(Schema.Array(Plugin)).annotate({
    expected: "an array of functions",
  }),
  loaders: Schema.optional(Schema.Record(Schema.String, Loader)).annotate({
    expected: "an object of functions",
  }),
  network: Schema.optional(
    Schema.Struct({
      retries: Schema.optional(
        Schema.Int.check(
          Schema.isGreaterThanOrEqualTo(0, {
            expected: "a non-negative integer",
          }),
        ),
      ).annotate({ expected: "a non-negative integer" }),
      timeout: Schema.optional(
        Schema.Finite.check(
          Schema.isGreaterThan(0, { expected: "a positive number" }),
        ),
      ).annotate({ expected: "a positive number" }),
    }),
  ).annotate({ expected: "an object" }),
  logger: Schema.optional(Logger).annotate({
    expected: "an object with info, warn and error functions",
  }),
});

const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1();

/** The first problem of an issue: where it is and what is wrong there. */
const toInvalidConfigError = ({ issue }: Schema.SchemaError) => {
  const [first] = formatIssue(issue).issues;

  return new InvalidConfigError({
    path: (first?.path ?? []).join("."),
    reason: first?.message ?? "Invalid value",
  });
};

/**
 * Decode a config. Fails with `InvalidConfigError` for its first problem.
 * The logger is decoded to a copy of its methods; take it from the config with `isLogger` instead.
 */
export const decodeConfig = (
  config: unknown,
): Effect.Effect<typeof MoniconConfig.Type, InvalidConfigError> =>
  Schema.decodeUnknownEffect(MoniconConfig)(config).pipe(
    Effect.mapError(toInvalidConfigError),
  );
