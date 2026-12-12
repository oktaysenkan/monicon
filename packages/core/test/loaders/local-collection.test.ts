import path from "node:path";
import { vol } from "memfs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadLocalCollection } from "../../src/loaders";
import { recordingLogger } from "../plugins/generate";

vi.mock("fs");

const { logger, messages } = recordingLogger();
const context = { fetch: vi.fn(), logger };

const icon = '<svg viewBox="0 0 24 24"><path d="M0 0h24"/></svg>';

describe("loadLocalCollection", () => {
  beforeEach(() => {
    vol.reset();
    vi.clearAllMocks();
  });

  it("names nested icons after their path", async () => {
    vol.fromJSON(
      {
        "icons/heart.svg": icon,
        "icons/ui/button.svg": icon,
        "icons/social/Git Hub.svg": icon,
      },
      process.cwd(),
    );

    const icons = await loadLocalCollection("icons")(context);

    expect(Object.keys(icons)).toEqual([
      "heart",
      "social/git-hub",
      "ui/button",
    ]);
  });

  it("finds icons in a directory whose name contains glob characters", async () => {
    vol.fromJSON({ "icons [v2]/heart.svg": icon }, process.cwd());

    expect(
      Object.keys(await loadLocalCollection("icons [v2]")(context)),
    ).toEqual(["heart"]);
  });

  it("rejects without a directory", async () => {
    await expect(
      loadLocalCollection({ directory: "" })(context),
    ).rejects.toThrow("directory is required");
  });

  it("accepts an absolute directory path", async () => {
    vol.fromJSON({ "icons/ui/button.svg": icon }, process.cwd());

    const icons = await loadLocalCollection(path.resolve("icons"))(context);

    expect(Object.keys(icons)).toEqual(["ui/button"]);
  });

  it("skips files that aren't valid SVGs with a warning", async () => {
    vol.fromJSON(
      { "icons/heart.svg": icon, "icons/broken.svg": "not an svg" },
      process.cwd(),
    );

    expect(Object.keys(await loadLocalCollection("icons")(context))).toEqual([
      "heart",
    ]);
    expect(messages("warn")).toEqual([
      `The file "${path.resolve("icons/broken.svg")}" is not a valid SVG.`,
    ]);
  });

  it("warns when the directory has no SVG files", async () => {
    vol.fromJSON({ "icons/readme.md": "" }, process.cwd());

    expect(await loadLocalCollection("icons")(context)).toEqual({});
    expect(messages("warn")).toEqual([
      'No files were found in the directory "icons".',
    ]);
  });
});
