import { MoniconErrorClass } from "./monicon-error-class";

/** `requireConfigFile` is set and no config file exists. */
export class ConfigFileNotFoundError extends MoniconErrorClass("ConfigFileNotFoundError")<{}> {
  override get message() {
    return "No config file found, please create a config file (monicon.config.ts). See https://monicon.dev/docs/configuration/overview for more information.";
  }
}
