import path from "node:path";
import { vol } from "memfs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadLocalCollection } from "../../src/loaders";

vi.mock("fs");

const icon = '<svg viewBox="0 0 24 24"><path d="M0 0h24"/></svg>';

describe("loadLocalCollection", () => {
  beforeEach(() => {
    vol.reset();
  });

  it("names nested icons after their path", async () => {
    vol.fromJSON(
      {
        "icons/heart.svg": icon,
        "icons/ui/button.svg": icon,
        "icons/social/Git Hub.svg": icon,
      },
      process.cwd()
    );

    const icons = await loadLocalCollection("icons")();

    expect(Object.keys(icons)).toEqual(["heart", "social/git-hub", "ui/button"]);
  });

  it("finds icons in a directory whose name contains glob characters", async () => {
    vol.fromJSON({ "icons [v2]/heart.svg": icon }, process.cwd());

    expect(Object.keys(await loadLocalCollection("icons [v2]")())).toEqual(["heart"]);
  });

  it("accepts an absolute directory path", async () => {
    vol.fromJSON({ "icons/ui/button.svg": icon }, process.cwd());

    const icons = await loadLocalCollection(path.resolve("icons"))();

    expect(Object.keys(icons)).toEqual(["ui/button"]);
  });

  it("skips files that aren't valid SVGs", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vol.fromJSON({ "icons/heart.svg": icon, "icons/broken.svg": "not an svg" }, process.cwd());

    expect(Object.keys(await loadLocalCollection("icons")())).toEqual(["heart"]);
  });
});
