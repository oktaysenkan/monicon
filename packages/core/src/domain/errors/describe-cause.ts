/** The cause of an error as one line of text, for the messages of Monicon errors. */
export const describeCause = (cause: unknown) => {
  if (cause instanceof Error) return `${cause.name}: ${cause.message}`;

  return String(cause);
};
