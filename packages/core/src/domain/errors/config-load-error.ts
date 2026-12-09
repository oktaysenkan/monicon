import { describeCause } from "./describe-cause";
import { MoniconErrorClass } from "./monicon-error-class";

/** The config file exists but can't be loaded: a syntax error or a module that throws. */
export class ConfigLoadError extends MoniconErrorClass("ConfigLoadError")<{
  readonly filepath: string;
  readonly cause: unknown;
}> {
  override get message() {
    return `Unable to load the config file "${this.filepath}". ${describeCause(this.cause)}`;
  }
}
