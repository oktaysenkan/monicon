import { inspect } from "node:util";
import { describe, expect, it } from "@effect/vitest";
import { InvalidIconNameError } from "./invalid-icon-name-error";

describe("InvalidIconNameError", () => {
  it("is printed like any other Error, with its message, stack and fields", () => {
    const printed = inspect(new InvalidIconNameError({ input: "home" }));

    expect(printed).toMatch(
      /^InvalidIconNameError: Invalid icon format: home\. Expected format: "prefix:name"\n\s+at /,
    );
    expect(printed).toContain("input: 'home'");
    expect(printed).toContain("_tag: 'InvalidIconNameError'");
  });

  it("is printed with its cause", () => {
    const error = new InvalidIconNameError({ input: "home" });
    Object.defineProperty(error, "cause", { value: new Error("root cause") });

    expect(inspect(error)).toContain("[cause]: Error: root cause");
  });
});
