import { mergeConfig } from "vitest/config";
import base from "@monicon/test-utils/vitest-config";

export default mergeConfig(base, {
  test: {
    server: {
      deps: {
        // Transform Effect's Node file system too, so tests that mock `fs` with memfs reach it
        inline: [/@effect\/platform-node/],
      },
    },
  },
});
