import { describe, expect, it, vi } from "vitest";
import { useFakeIconify } from "@monicon/test-utils";
import { generateIcons } from "../src/utils";

const jsdomInstances = vi.hoisted(() => ({ count: 0 }));

vi.mock("jsdom", async (importOriginal) => {
  const original = await importOriginal<typeof import("jsdom")>();

  class CountingJSDOM extends original.JSDOM {
    constructor(...args: ConstructorParameters<typeof original.JSDOM>) {
      super(...args);
      jsdomInstances.count++;
    }
  }

  return { ...original, JSDOM: CountingJSDOM };
});

describe("generateIcons with a large collection", () => {
  useFakeIconify();

  it("parses every icon with a single JSDOM instance", async () => {
    const icons = await generateIcons({
      icons: [],
      watch: false,
      plugins: [],
      loaders: {},
      collections: ["mdi"],
    });

    expect(icons.length).toBeGreaterThan(10_000);
    expect(jsdomInstances.count).toBe(1);
  });
});
