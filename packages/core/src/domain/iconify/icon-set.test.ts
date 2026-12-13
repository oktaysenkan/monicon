import type { IconifyJSON } from "@iconify/types";
import { describe, expect, it } from "@effect/vitest";
import {
  chunkStrings,
  iconFromIconSet,
  iconsFromCollection,
  mergeIconSets,
} from "./icon-set";

const fixture: IconifyJSON = {
  prefix: "fixture",
  icons: {
    arrow: { body: '<path d="M0 0h10"/>', width: 24, height: 24 },
    droplet: {
      body: '<path d="M1 1"/>',
      left: 0.1,
      top: 0.1,
      width: 24,
      height: 24,
    },
  },
  aliases: {
    "arrow-down": { parent: "arrow", rotate: 1 },
    "arrow-left": { parent: "arrow", hFlip: true },
    apache: { parent: "droplet" },
  },
};

describe("iconFromIconSet", () => {
  it("names the icon after the set's prefix", () => {
    expect(iconFromIconSet(fixture, "arrow")).toMatchObject({
      name: "fixture:arrow",
      width: 24,
      height: 24,
    });
  });

  it("returns an alias under its own name", () => {
    expect(iconFromIconSet(fixture, "apache")?.name).toBe("fixture:apache");
  });

  it("applies rotation and flips", () => {
    expect(iconFromIconSet(fixture, "arrow-down")?.body).toContain(
      'transform="rotate(90 12 12)"',
    );
    expect(iconFromIconSet(fixture, "arrow-left")?.body).toContain(
      "scale(-1 1)",
    );
  });

  it("keeps left and top offsets in the viewBox", () => {
    expect(iconFromIconSet(fixture, "droplet")?.svg).toContain(
      'viewBox="0.1 0.1 24 24"',
    );
  });

  it("returns null for a name the set doesn't have", () => {
    expect(iconFromIconSet(fixture, "missing")).toBeNull();
  });
});

describe("iconsFromCollection", () => {
  it("includes every icon and alias", () => {
    expect(iconsFromCollection(fixture).map((icon) => icon.name)).toEqual([
      "fixture:arrow",
      "fixture:droplet",
      "fixture:arrow-down",
      "fixture:arrow-left",
      "fixture:apache",
    ]);
  });
});

describe("mergeIconSets", () => {
  it("merges icons, aliases and not found names", () => {
    const merged = mergeIconSets(
      { prefix: "p", icons: { a: { body: "a" } }, not_found: ["x"] },
      {
        prefix: "p",
        icons: { b: { body: "b" } },
        aliases: { c: { parent: "b" } },
        not_found: ["y"],
      },
    );

    expect(merged).toEqual({
      prefix: "p",
      icons: { a: { body: "a" }, b: { body: "b" } },
      aliases: { c: { parent: "b" } },
      not_found: ["x", "y"],
    });
  });
});

describe("chunkStrings", () => {
  it("puts a name longer than the limit in its own chunk", () => {
    const long = "x".repeat(500);

    expect(chunkStrings([long, "a"])).toEqual([[long], ["a"]]);
  });

  it("keeps each chunk under the limit", () => {
    expect(chunkStrings(["aaa", "bbb", "ccc"], 6)).toEqual([
      ["aaa", "bbb"],
      ["ccc"],
    ]);
  });
});
