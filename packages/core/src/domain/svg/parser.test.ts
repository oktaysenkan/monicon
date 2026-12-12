import { describe, expect, it } from "@effect/vitest";
import { getParser } from "./parser";

describe("getParser", () => {
  it("returns the same parser on every call", () => {
    expect(getParser()).toBe(getParser());
  });

  it("parses SVG markup", () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0"/></svg>';

    const document = getParser().parseFromString(svg, "image/svg+xml");

    expect(document.documentElement.outerHTML).toBe(svg);
  });
});
