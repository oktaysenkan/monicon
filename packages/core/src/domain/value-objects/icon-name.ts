import { Effect } from "effect";
import { InvalidIconNameError } from "../errors/invalid-icon-name-error";

/** The "prefix:name" that identifies an icon, such as "mdi:home". */
export interface IconName {
  /** The Iconify collection or loader the icon comes from: "mdi". */
  readonly prefix: string;
  /** The part after the colon: "home". */
  readonly name: string;
}

/** Fails with `InvalidIconNameError` unless the input has exactly one colon. */
export const parseIconName = (
  input: string,
): Effect.Effect<IconName, InvalidIconNameError> => {
  const parts = input.split(":");

  if (parts.length !== 2) {
    return Effect.fail(new InvalidIconNameError({ input }));
  }

  const [prefix, name] = parts;

  return Effect.succeed({ prefix, name });
};
