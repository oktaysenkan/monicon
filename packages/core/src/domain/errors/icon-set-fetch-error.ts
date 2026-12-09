import { describeCause } from "./describe-cause";
import { MoniconErrorClass } from "./monicon-error-class";

/**
 * An Iconify request still fails after its retries. `status` is the HTTP status of the last
 * response, or `null` when there was none (network error, timeout).
 */
export class IconSetFetchError extends MoniconErrorClass("IconSetFetchError")<{
  readonly url: string;
  readonly status: number | null;
  readonly cause?: unknown;
}> {
  override get message() {
    if (this.status === null) {
      return `Request to "${this.url}" failed. ${describeCause(this.cause)}`;
    }

    if (this.status >= 200 && this.status < 300) {
      return `Unable to parse the response from "${this.url}".`;
    }

    return `Request to "${this.url}" failed with status ${this.status}.`;
  }
}
