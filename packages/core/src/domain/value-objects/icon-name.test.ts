import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { parseIconName } from "./icon-name";

describe("parseIconName", () => {
  it("splits an icon name into its prefix and name", async () => {
    await expect(Effect.runPromise(parseIconName("mdi:home"))).resolves.toEqual({
      prefix: "mdi",
      name: "home",
    });
  });

  it.each(["home", "mdi:home:outline"])(
    "fails with InvalidIconNameError for %j",
    async (input) => {
      const error = await Effect.runPromise(Effect.flip(parseIconName(input)));

      expect(error._tag).toBe("InvalidIconNameError");
      expect(error.input).toBe(input);
      expect(error.message).toBe(
        `Invalid icon format: ${input}. Expected format: "prefix:name"`
      );
    }
  );
});
