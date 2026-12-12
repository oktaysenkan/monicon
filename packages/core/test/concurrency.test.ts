import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  captureConsole,
  createProject,
  useFakeIconify,
} from "@monicon/test-utils";
import { bootstrap } from "../src";
import { clean, react } from "../src/plugins";

const countFiles = (dir: string) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile()).length;

describe("concurrent bootstrap runs", () => {
  useFakeIconify();

  it("generate every file when they share an output directory", async () => {
    captureConsole();
    await createProject();

    const icons = [
      "mdi:home",
      "mdi:account",
      "lucide:heart",
      "feather:activity",
      "logos:react",
      "mdi:menu",
    ];
    const config = () => ({
      icons,
      plugins: [
        clean({ patterns: ["components/icons"] }),
        react({ outputPath: "components/icons" }),
      ],
    });

    for (let trial = 0; trial < 10; trial++) {
      const results = await Promise.allSettled([
        bootstrap(config()),
        bootstrap(config()),
        bootstrap(config()),
      ]);

      expect(results.filter((result) => result.status === "rejected")).toEqual(
        [],
      );
      expect(countFiles("components/icons")).toBe(icons.length);
    }
  });
});
