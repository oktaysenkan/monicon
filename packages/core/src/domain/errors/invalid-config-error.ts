import { MoniconErrorClass } from "./monicon-error-class";

/** A field of the merged config has the wrong type. `path` names the field, such as "network.retries". */
export class InvalidConfigError extends MoniconErrorClass("InvalidConfigError")<{
  readonly path: string;
  readonly expected: string;
}> {
  override get message() {
    return `Invalid config: "${this.path}" must be ${this.expected}.`;
  }
}
