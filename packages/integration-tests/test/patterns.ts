/** A Monicon error, which no run should log unless the test makes it fail */
export const MONICON_ERROR = /\[Monicon\][^\n]*(fail|error)/i;

/** The error of an Iconify request that still answers 503 after its retries */
export const ICONIFY_DOWN =
  /Request to "https:\/\/api\.iconify\.design\/[^"]+" failed with status 503/;

/** What core logs when a regeneration in watch mode fails */
export const CONFIG_CHANGE_FAILED =
  /Failed to apply the config change, keeping the previously generated icons/;

/** What core logs once it watches the config file */
export const WATCHING = /\[Monicon\] Watching for config changes/;

/** What core logs when the first generation in watch mode fails on a request, to try it again */
export const FIRST_GENERATION_RETRY =
  /Failed to generate the icons\. Retrying in \d+s/;
