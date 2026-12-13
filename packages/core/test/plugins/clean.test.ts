import path from "path";
import { vol } from "memfs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clean } from "../../src/plugins";

vi.mock("fs");

const runClean = (options: Parameters<typeof clean>[0]) =>
  clean(options)({ icons: [] }).beforeWriteFiles?.({
    files: [],
    configUpdated: false,
    configFilePath: "",
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  });

/** Files left in the volume (`toJSON` lists empty directories as `null`) */
const remainingFiles = () =>
  Object.entries(vol.toJSON(process.cwd(), undefined, true))
    .filter(([, content]) => content !== null)
    .map(([file]) => path.relative(process.cwd(), file));

describe("clean plugin", () => {
  beforeEach(() => {
    // memfs resolves relative paths against its own root, "/": glob, which scans `process.cwd()`,
    // has to see the same directory
    vi.spyOn(process, "cwd").mockReturnValue("/");
    vol.reset();
    vol.fromJSON(
      {
        "src/components/icons/mdi/home.tsx": "",
        "src/components/icons/mdi/account.tsx": "",
        "src/app.tsx": "",
      },
      process.cwd(),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("removes the directories and files matching its patterns", async () => {
    await runClean({ patterns: ["src/components/icons"] });

    expect(remainingFiles()).toEqual(["src/app.tsx"]);
  });

  it("does nothing when disabled", async () => {
    await runClean({ patterns: ["src/components/icons"], enabled: false });

    expect(remainingFiles()).toHaveLength(3);
  });
});
