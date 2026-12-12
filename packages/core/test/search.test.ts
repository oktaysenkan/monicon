import { describe, expect, it } from "vitest";
import { fakeIconify, useFakeIconify } from "@monicon/test-utils";
import { isMoniconError, searchIcons } from "../src";

describe("searchIcons", () => {
  useFakeIconify();

  it("resolves to the names of the icons that match, in the prefix", async () => {
    const icons = await searchIcons("home", { prefix: "mdi", limit: 100 });

    expect(icons).toContain("mdi:home");
    expect(icons.every((icon) => icon.startsWith("mdi:"))).toBe(true);
    expect(icons.every((icon) => icon.includes("home"))).toBe(true);
  });

  it("resolves to 32 icons at most by default, and to `limit` when set", async () => {
    expect(await searchIcons("a")).toHaveLength(32);
    expect(await searchIcons("a", { limit: 3 })).toHaveLength(3);
  });

  it("resolves to an empty array when nothing matches", async () => {
    expect(await searchIcons("home", { prefix: "not-a-collection" })).toEqual(
      [],
    );
  });

  it("rejects with IconSetFetchError when Iconify can't be reached, after the retries", async () => {
    fakeIconify.state.failStatus = 503;

    const error = await searchIcons("home", { network: { retries: 1 } }).catch(
      (error: unknown) => error,
    );

    expect(isMoniconError(error)).toBe(true);
    expect(error).toMatchObject({ name: "IconSetFetchError", status: 503 });
    expect(fakeIconify.state.calls).toHaveLength(2);
  });
});
