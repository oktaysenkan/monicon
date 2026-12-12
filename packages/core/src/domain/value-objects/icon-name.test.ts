import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { parseIconName } from "./icon-name";

describe("parseIconName", () => {
  it.effect("splits an icon name into its prefix and name", () =>
    Effect.gen(function* () {
      expect(yield* parseIconName("mdi:home")).toEqual({
        prefix: "mdi",
        name: "home",
      });
    }),
  );

  it.effect.each(["home", "mdi:home:outline"])(
    "fails with InvalidIconNameError for %j",
    (input) =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(parseIconName(input));

        expect(error._tag).toBe("InvalidIconNameError");
        expect(error.input).toBe(input);
        expect(error.message).toBe(
          `Invalid icon format: ${input}. Expected format: "prefix:name"`,
        );
      }),
  );
});
