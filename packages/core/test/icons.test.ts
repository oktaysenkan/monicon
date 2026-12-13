import { describe, expect, it } from "vitest";
import {
  captureConsole,
  createProject,
  fakeIconify,
  useFakeIconify,
} from "@monicon/test-utils";
import { bootstrap, isMoniconError, type MoniconConfig } from "../src";
import { svg } from "../src/plugins";
import { iconsFor } from "./plugins/generate";

const byName = async (config: MoniconConfig) =>
  Object.fromEntries((await iconsFor(config)).map((icon) => [icon.name, icon]));

describe("collecting icons from Iconify", () => {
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
        icons: {
          "apache-http": { body: '<path d="M1 1"/>', width: 128, height: 256 },
        },
        aliases: { apache: { parent: "apache-http" } },
      });

      const icons = await byName({ icons: ["logos:apache"] });

      expect(Object.keys(icons)).toEqual(["logos:apache"]);
      expect(icons["logos:apache"].svg).toContain('viewBox="0 0 128 256"');
    });

    it("includes every alias of a full collection", async () => {
      const icons = await byName({ collections: ["mdi"] });

      const mdi = require("@iconify/json/json/mdi.json");
      const expected =
        Object.keys(mdi.icons).length + Object.keys(mdi.aliases).length;

      expect(Object.keys(icons)).toHaveLength(expected);
      expect(icons["mdi:arrow-down-drop"].body).toBe(
        icons["mdi:menu-down"].body,
      );
    });
  });

  it("keeps left and top offsets in the viewBox", async () => {
    const icons = await byName({ icons: ["eva:droplet-fill"] });

    expect(icons["eva:droplet-fill"].svg).toContain('viewBox="0.1 0.1 24 24"');
  });

  it("splits long lists of names into several requests", async () => {
    const names = Array.from(
      { length: 80 },
      (_, index) => `mdi:icon-number-${index}`,
    );

    await byName({ icons: names });

    expect(fakeIconify.state.calls.length).toBeGreaterThan(1);
    const namesLength = (url: string) =>
      new URL(url).searchParams.get("icons")!.replaceAll(",", "").length;

    expect(
      fakeIconify.state.calls.every((url) => namesLength(url) <= 400),
    ).toBe(true);
  });

  describe("missing icons", () => {
    it("skips an unknown collection with a warning and keeps the other icons", async () => {
      const output = captureConsole();

      const icons = await byName({ icons: ["mdii:home", "mdi:home"] });

      expect(Object.keys(icons)).toEqual(["mdi:home"]);
      expect(output.warnings()).toContain(
        '[Monicon] Unknown icon collection "mdii"',
      );
      expect(output.warnings()).toContain('"mdii:home"');
    });

    it("skips each icon that doesn't exist with a warning", async () => {
      const output = captureConsole();

      const icons = await byName({ icons: ["mdi:home", "mdi:does-not-exist"] });

      expect(Object.keys(icons)).toEqual(["mdi:home"]);
      expect(output.warnings()).toContain(
        'Icon "mdi:does-not-exist" was not found',
      );
    });

    it("skips an unknown entry in `collections` with a warning", async () => {
      const output = captureConsole();

      const icons = await byName({ collections: ["not-a-collection"] });

      expect(icons).toEqual({});
      expect(output.warnings()).toContain(
        'Unknown icon collection "not-a-collection"',
      );
    });
  });

  it("rejects bootstrap() with IconSetFetchError and the HTTP status when a request fails", async () => {
    captureConsole();
    await createProject();
    fakeIconify.state.failStatus = 502;

    const error = await bootstrap({
      icons: ["mdi:home"],
      plugins: [svg({ outputPath: "out" })],
    }).catch((error: unknown) => error);

    expect(isMoniconError(error)).toBe(true);
    expect(error).toMatchObject({
      name: "IconSetFetchError",
      status: 502,
      url: "https://api.iconify.design/mdi.json?icons=home",
    });
    expect((error as Error).message).toMatch(/status 502/);
  });
});
