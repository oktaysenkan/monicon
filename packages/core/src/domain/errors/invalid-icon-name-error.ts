import { MoniconErrorClass } from "./monicon-error-class";

/**
 * An entry in `icons` is not "prefix:name". Only fixing the config helps.
 */
export class InvalidIconNameError extends MoniconErrorClass(
  "InvalidIconNameError"
)<{
  readonly input: string;
}> {
  override get message() {
    return `Invalid icon format: ${this.input}. Expected format: "prefix:name"`;
  }
}
