import type { MoniconConfig } from "../types";
import { bootstrap, type MoniconHandle } from "./bootstrap";

/** Starts Monicon once for a bundler integration. */
export type MoniconIntegration = {
  /**
   * Start Monicon, or join the start already running. After a start fails, the next call tries
   * again.
   * @param defaults - Options the integration sets, such as `watch`; the user's options win
   */
  start(defaults?: MoniconConfig): Promise<MoniconHandle>;
  /** Stop Monicon if it was started: close the watcher and cancel a running generation. */
  stop(): Promise<void>;
};

/**
 * Create the start-once helper a bundler integration uses
 * @param options - The user's options, merged over the config file
 */
export const createIntegration = (
  options?: MoniconConfig,
): MoniconIntegration => {
  let started: Promise<MoniconHandle> | null = null;

  return {
    start(defaults) {
      if (!started) {
        const attempt = bootstrap({ ...defaults, ...options });

        started = attempt;

        attempt.catch(() => {
          if (started === attempt) started = null;
        });
      }

      return started;
    },

    async stop() {
      const handle = await started?.catch(() => null);

      await handle?.stop();
    },
  };
};
