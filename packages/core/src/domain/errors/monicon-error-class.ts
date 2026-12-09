import { Data } from "effect";

const nodeInspect = Symbol.for("nodejs.util.inspect.custom");

type Inspect = (value: unknown, options?: object) => string;

/**
 * Print the error the way Node prints any Error: name, message, stack, cause
 * and fields. Effect prints tagged errors as their fields only, which would
 * hide the message from anyone reading Monicon's logs.
 */
function inspectAsError(
  this: Error,
  _depth: number,
  options: object,
  inspect: Inspect
) {
  return inspect(this, { ...options, customInspect: false });
}

/**
 * The base class of every Monicon error: a `Data.TaggedError` whose `name`
 * equals its `_tag`. Describe the message with a `message`
 * getter in the subclass; Effect leaves it empty.
 */
export const MoniconErrorClass = <Tag extends string>(tag: Tag) => {
  // Each call returns a new class, so this changes the errors of this tag only
  const Base = Data.TaggedError(tag);

  Object.defineProperty(Base.prototype, nodeInspect, {
    value: inspectAsError,
    writable: true,
    configurable: true,
  });

  /**
   * Keeps the message the subclass describes as a plain property, as on any
   * Error: code that reports an error may rewrite its message, as Vite does
   * with the plugin's name, and a getter alone would make that throw.
   */
  class MoniconError extends (Base as unknown as new (args: unknown) => Error) {
    constructor(args: unknown) {
      super(args);

      Object.defineProperty(this, "message", {
        value: this.message,
        writable: true,
        configurable: true,
        enumerable: false,
      });
    }
  }

  return MoniconError as unknown as typeof Base;
};
