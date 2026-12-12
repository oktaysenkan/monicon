const nodeInspect = Symbol.for("nodejs.util.inspect.custom");

type Inspect = (value: unknown, options?: object) => string;

/**
 * Print the error the way Node prints any Error: name, message, stack, cause and fields. Effect
 * prints tagged errors as their fields only, which would hide the message from anyone reading
 * Monicon's logs.
 */
function inspectAsError(
  this: Error,
  _depth: number,
  options: object,
  inspect: Inspect,
) {
  return inspect(this, { ...options, customInspect: false });
}

/**
 * Make Node print the errors of `errorClass` as Errors. Call it in a static block of each Monicon
 * error: `static { printAsError(this); }`.
 */
export const printAsError = (errorClass: { readonly prototype: Error }) =>
  Object.defineProperty(errorClass.prototype, nodeInspect, {
    value: inspectAsError,
    writable: true,
    configurable: true,
  });
