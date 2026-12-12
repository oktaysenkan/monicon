import path from "node:path";
import { Effect, Layer } from "effect";
import { type Mock, vi } from "vitest";
import type { Icon, MoniconConfig, MoniconLogger } from "../../src";
import type { MoniconPluginFunction } from "../../src/plugins";
import { NetworkOptions } from "../../src/application/ports/network-options";
import { collectIcons } from "../../src/application/use-cases/collect-icons";
import { issueMessage } from "../../src/domain/issue";
import * as GlobalFetch from "../../src/infrastructure/http/global-fetch";
import * as PolicyLoaderFetch from "../../src/infrastructure/http/loader-fetch";
import * as IconifyIconSets from "../../src/infrastructure/iconify/iconify-icon-sets";
import * as EffectLogger from "../../src/infrastructure/logger/effect-logger";

const { consoleLogger } = EffectLogger;

/** The adapters a generation collects icons with */
const IconSourcesLive = Layer.mergeAll(
  IconifyIconSets.layer,
  PolicyLoaderFetch.layer,
).pipe(Layer.provideMerge(GlobalFetch.layer));

type RecordingLogger = {
  [Level in keyof MoniconLogger]: Mock<MoniconLogger[Level]>;
};

/** A logger that records each message, by level */
export const recordingLogger = () => {
  const logger: RecordingLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  const messages = (level: keyof typeof logger) =>
    logger[level].mock.calls.map(([message]) => message);

  return { logger, messages };
};

/**
 * Collect icons the way a generation does, against the real Iconify adapter, and warn about the
 * skipped ones through `logger`
 */
export const iconsFor = async (
  config: MoniconConfig,
  logger: MoniconLogger = consoleLogger,
): Promise<Icon[]> => {
  const { icons, issues } = await Effect.runPromise(
    collectIcons({
      icons: config.icons ?? [],
      collections: config.collections ?? [],
      loaders: config.loaders ?? {},
    }).pipe(
      Effect.provide(IconSourcesLive),
      Effect.provideService(NetworkOptions, config.network ?? {}),
      Effect.provide(EffectLogger.layer(logger)),
    ),
  );

  issues.forEach((issue) => logger.warn(issueMessage(issue)));

  return icons;
};

/**
 * Run a plugin's `generate` hook
 * @returns The generated files' contents, by path relative to the working directory
 */
export const generateFiles = async (
  plugin: MoniconPluginFunction,
  icons: Icon[],
  logger: MoniconLogger = consoleLogger,
) => {
  const files = await plugin({ icons }).generate({
    icons,
    configUpdated: false,
    configFilePath: "",
    logger,
  });

  return Object.fromEntries(
    files.map((file) => [
      path.relative(process.cwd(), file.path),
      file.content,
    ]),
  );
};
