import { Result } from "better-result";
import { parseSync } from "svgson";

export const isValidSvg = (svg: string) =>
  Result.try(() => parseSync(svg)).match({
    ok: (node) => node.name === "svg",
    err: () => false,
  });
