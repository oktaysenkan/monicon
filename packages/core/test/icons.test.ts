import { describe, expect, it } from "vitest";
import { captureConsole, fakeIconify, useFakeIconify } from "@monicon/test-utils";
import type { MoniconConfig } from "../src";
import { chunkStrings, generateIcons } from "../src/utils";

const config = (overrides: MoniconConfig): Required<MoniconConfig> => ({
  icons: [],
  watch: false,
  plugins: [],
  loaders: {},
  collections: [],
  ...overrides,
});

const byName = async (overrides: MoniconConfig) =>
  Object.fromEntries(
    (await generateIcons(config(overrides))).map((icon) => [icon.name, icon])
  );

describe("generateIcons", () => {
  useFakeIconify();

  describe("aliases", () => {
    it("returns an alias under its own name", async () => {
      const icons = await byName({ icons: ["mdi:arrow-down-drop"] });

      expect(Object.keys(icons)).toEqual(["mdi:arrow-down-drop"]);
      expect(icons["mdi:arrow-down-drop"].body).toContain('d="m7 10l5 5l5-5z"');
    });

    it("returns the alias, not its parent", async () => {
      fakeIconify.addSet({
        prefix: "logos",
        icons: { "apache-http": { body: '<path d="M1 1"/>', width: 128, height: 256 } },
        aliases: { apache: { parent: "apache-http" } },
      });

      const icons = await byName({ icons: ["logos:apache"] });

      expect(Object.keys(icons)).toEqual(["logos:apache"]);
      expect(icons["logos:apache"].svg).toContain('viewBox="0 0 128 256"');
    });

    it("includes every alias of a full collection", async () => {
      const icons = await byName({ collections: ["mdi"] });

      const mdi = require("@iconify/json/json/mdi.json");
      const expected = Object.keys(mdi.icons).length + Object.keys(mdi.aliases).length;

      expect(Object.keys(icons)).toHaveLength(expected);
      expect(icons["mdi:arrow-down-drop"].body).toBe(icons["mdi:menu-down"].body);
    });

    it("applies rotation and flips", async () => {
      fakeIconify.addSet({
        prefix: "fixture",
        icons: { arrow: { body: '<path d="M0 0h10"/>', width: 24, height: 24 } },
        aliases: {
          "arrow-down": { parent: "arrow", rotate: 1 },
          "arrow-left": { parent: "arrow", hFlip: true },
        },
      });

      const icons = await byName({ icons: ["fixture:arrow-down", "fixture:arrow-left"] });

      expect(icons["fixture:arrow-down"].body).toContain('transform="rotate(90 12 12)"');
      expect(icons["fixture:arrow-left"].body).toContain("scale(-1 1)");
    });
  });

  it("keeps left and top offsets in the viewBox", async () => {
    const icons = await byName({ icons: ["eva:droplet-fill"] });

    expect(icons["eva:droplet-fill"].svg).toContain('viewBox="0.1 0.1 24 24"');
  });

  describe("missing icons", () => {
    it("skips an unknown collection with a warning and keeps the other icons", async () => {
      const output = captureConsole();

      const icons = await byName({ icons: ["mdii:home", "mdi:home"] });

      expect(Object.keys(icons)).toEqual(["mdi:home"]);
      expect(output.warnings()).toContain('Unknown icon collection "mdii"');
      expect(output.warnings()).toContain('"mdii:home"');
    });

    it("skips each icon that doesn't exist with a warning", async () => {
      const output = captureConsole();

      const icons = await byName({ icons: ["mdi:home", "mdi:does-not-exist"] });

      expect(Object.keys(icons)).toEqual(["mdi:home"]);
      expect(output.warnings()).toContain('Icon "mdi:does-not-exist" was not found');
    });

    it("skips an unknown entry in `collections` with a warning", async () => {
      const output = captureConsole();

      const icons = await byName({ collections: ["not-a-collection"] });

      expect(icons).toEqual({});
      expect(output.warnings()).toContain('Unknown icon collection "not-a-collection"');
    });
  });

  it("rejects with the HTTP status when a request fails", async () => {
    fakeIconify.state.failStatus = 502;

    await expect(generateIcons(config({ icons: ["mdi:home"] }))).rejects.toThrow(/status 502/);
  });
});

describe("chunkStrings", () => {
  it("puts a name longer than the limit in its own chunk", () => {
    const long = "x".repeat(500);

    expect(chunkStrings([long, "a"])).toEqual([[long], ["a"]]);
  });
});
