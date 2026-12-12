import { describe, expect, it } from "vitest";
import type { Icon } from "../../src";
import { createPlugin, generic, getIconFilePath } from "../../src/plugins";
import { generateFiles, recordingLogger } from "./generate";

const icon = (name: string): Icon => ({
  name,
  body: '<path d="M0 0"/>',
  svg: '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>',
  width: 24,
  height: 24,
});

describe("createPlugin", () => {
  it("writes each icon to its own file", async () => {
    const files = await generateFiles(
      createPlugin({
        outputPath: "out",
        extension: "txt",
        content: (icon) => icon.name,
      }),
      [icon("mdi:home"), icon("lucide:heart")],
    );

    expect(files).toEqual({
      "out/mdi/home.txt": "mdi:home",
      "out/lucide/heart.txt": "lucide:heart",
    });
  });

  it("skips an icon without content and warns about it through the context's logger", async () => {
    const { logger, messages } = recordingLogger();

    const files = await generateFiles(
      createPlugin({
        name: "g",
        outputPath: "out",
        content: (icon) => (icon.name === "mdi:home" ? "" : icon.svg),
      }),
      [icon("mdi:home"), icon("mdi:account")],
      logger,
    );

    expect(Object.keys(files)).toEqual(["out/mdi/account.svg"]);
    expect(messages("warn")).toEqual([
      'No content found for icon "mdi:home" in "g" plugin',
    ]);
  });

  it("rejects when the content function throws", async () => {
    const cause = new Error("template failed");

    await expect(
      generateFiles(
        createPlugin({
          outputPath: "out",
          content: () => {
            throw cause;
          },
        }),
        [icon("mdi:home")],
        recordingLogger().logger,
      ),
    ).rejects.toBe(cause);
  });

  it("skips every icon when no content option is given", async () => {
    const files = await generateFiles(
      createPlugin({ outputPath: "out" }),
      [icon("mdi:home")],
      recordingLogger().logger,
    );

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

describe("generic", () => {
  it("is the deprecated name of createPlugin", () => {
    expect(generic).toBe(createPlugin);
  });
});
