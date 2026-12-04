import { describe, expect, it } from "vitest";
import { captureConsole } from "@monicon/test-utils";
import type { Icon } from "../../src";
import { generic, getIconFilePath } from "../../src/plugins";
import { generateFiles } from "./generate";

const icon = (name: string): Icon => ({
  name,
  body: '<path d="M0 0"/>',
  svg: '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>',
  width: 24,
  height: 24,
});

describe("generic plugin", () => {
  it("writes each icon to its own file", async () => {
    const files = await generateFiles(
      generic({ outputPath: "out", extension: "txt", content: (icon) => icon.name }),
      [icon("mdi:home"), icon("lucide:heart")]
    );

    expect(files).toEqual({ "out/mdi/home.txt": "mdi:home", "out/lucide/heart.txt": "lucide:heart" });
  });

  it("skips an icon without content and warns about it", async () => {
    const output = captureConsole();

    const files = await generateFiles(
      generic({
        name: "g",
        outputPath: "out",
        content: (icon) => (icon.name === "mdi:home" ? "" : icon.svg),
      }),
      [icon("mdi:home"), icon("mdi:account")]
    );

    expect(Object.keys(files)).toEqual(["out/mdi/account.svg"]);
    expect(output.warnings()).toContain('No content found for icon "mdi:home"');
  });

  it("skips every icon when no content option is given", async () => {
    captureConsole();

    const files = await generateFiles(generic({ outputPath: "out" }), [icon("mdi:home")]);

    expect(files).toEqual({});
  });
});

describe("getIconFilePath", () => {
  it("turns the collection into a directory", () => {
    expect(getIconFilePath(icon("mdi:home"))).toBe("mdi/home");
  });

  it("slugifies the icon name", () => {
    expect(getIconFilePath(icon("Custom:My Icon"))).toBe("custom/my-icon");
  });
});
