import { Predicate } from "effect";

/** The cause of an error as one line of text, for the messages of Monicon errors. */
export const describeCause = (cause: unknown) =>
  Predicate.isError(cause) ? `${cause.name}: ${cause.message}` : String(cause);
