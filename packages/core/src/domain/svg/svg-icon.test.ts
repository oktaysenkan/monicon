import { describe, expect, it } from "@effect/vitest";
import { iconFromSvg, transformIcon } from "./svg-icon";

describe("transformIcon", () => {
  it("keeps the presentation attributes of the root <svg>", () => {
    const icon = transformIcon(
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="lucide"><path d="M1 1"/></svg>',
    );

    expect(icon.body).toBe(
      '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 1"></path></g>',
    );
    expect(icon.body).not.toContain("class");
  });

  it("keeps a negative viewBox origin", () => {
    const icon = transformIcon(
      '<svg viewBox="-4 -4 32 32"><path d="M0 0"/></svg>',
    );

    expect(icon).toMatchObject({ left: -4, top: -4, width: 32, height: 32 });
  });

  it("accepts commas in the viewBox", () => {
    const icon = transformIcon(
      '<svg viewBox="0,0,48,48"><path d="M0 0"/></svg>',
    );

    expect(icon).toMatchObject({ left: 0, top: 0, width: 48, height: 48 });
  });

  it("falls back to width and height without a viewBox", () => {
    const icon = transformIcon(
      '<svg width="48" height="32px"><path d="M0 0"/></svg>',
    );

    expect(icon).toMatchObject({ left: 0, top: 0, width: 48, height: 32 });
  });
});

describe("iconFromSvg", () => {
  it("keeps the viewBox origin", () => {
    const icon = iconFromSvg(
      "local:offset",
      '<svg viewBox="-4 -4 32 32" fill="none"><path d="M0 0"/></svg>',
    );

    expect(icon).toMatchObject({ name: "local:offset", left: -4, top: -4 });
    expect(icon?.svg).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 32 32"><g fill="none"><path d="M0 0"/></g></svg>',
    );
  });

  it("returns null for markup that isn't an SVG document", () => {
    expect(iconFromSvg("local:text", "not an svg")).toBeNull();
    expect(iconFromSvg("local:div", "<div></div>")).toBeNull();
    expect(iconFromSvg("local:broken", "<svg><path></svg>")).toBeNull();
  });
});
