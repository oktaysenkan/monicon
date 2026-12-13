import { describe, expect, it } from "vitest";
import type { Icon } from "../../src";
import { debuggerPlugin } from "../../src/plugins";
import { recordingLogger } from "./generate";

const icons: Icon[] = [
  { name: "mdi:home", body: "", svg: "<svg/>", width: 24, height: 24 },
];
const files = [{ path: "/out/mdi/home.svg", content: "<svg/>" }];

const runHooks = (options: Parameters<typeof debuggerPlugin>[0]) => {
  const { logger, messages } = recordingLogger();
  const base = { configUpdated: false, configFilePath: "", logger };
  const plugin = debuggerPlugin(options)({ icons });

  plugin.onPluginsLoad?.({ ...base, plugins: ["a", "b"] });
  plugin.beforeGenerate?.({ ...base, icons });
  plugin.generate({ ...base, icons });
  plugin.afterGenerate?.({ ...base, icons });
  plugin.beforeWriteFiles?.({ ...base, files });
  plugin.afterWriteFiles?.({ ...base, files });

  return messages("info");
};

describe("debugger plugin", () => {
  it("logs every hook through the context's logger", () => {
    expect(runHooks(undefined)).toEqual([
      "[Debugger Plugin] On plugins load 2 plugins",
      "[Debugger Plugin] Before generate 1 icons",
      "[Debugger Plugin] After generate 1 icons",
      "[Debugger Plugin] Before write files 1 files",
      "[Debugger Plugin] After write files 1 files",
    ]);
  });

  it("logs nothing when disabled", () => {
    expect(runHooks({ enabled: false })).toEqual([]);
  });
});
