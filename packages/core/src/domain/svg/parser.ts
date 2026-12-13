import { JSDOM } from "jsdom";

let parser: DOMParser | undefined;

/**
 * Share one DOMParser, created on first use: a JSDOM instance per icon is slow and memory hungry
 */
export const getParser = () => (parser ??= new new JSDOM().window.DOMParser());
