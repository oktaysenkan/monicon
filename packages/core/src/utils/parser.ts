import { JSDOM } from "jsdom";
import * as _ from "radashi";

/**
 * Share one DOMParser, a JSDOM instance per icon is slow and memory hungry
 */
export const getParser = _.once(() => {
  const { window } = new JSDOM();

  return new window.DOMParser();
});
