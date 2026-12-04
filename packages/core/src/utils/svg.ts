import { JSDOM } from "jsdom";
import { parseSync, stringify, type INode } from "svgson";

export type SvgSource = {
  body: string;
  width: number;
  height: number;
  left?: number;
  top?: number;
};

export const toPx = (value: string) => {
  if (value.endsWith("em")) {
    return parseFloat(value) * 16;
  }

  return parseFloat(value);
};

const DEFAULT_SIZE = 16;

/**
 * Root `<svg>` attributes that don't affect how the shapes are painted
 */
const isNonPresentationalAttribute = (name: string) =>
  name === "xmlns" ||
  name.startsWith("xmlns:") ||
  name.startsWith("xml:") ||
  name.startsWith("aria-") ||
  name.startsWith("data-") ||
  [
    "version",
    "baseProfile",
    "viewBox",
    "width",
    "height",
    "x",
    "y",
    "id",
    "class",
    "role",
    "focusable",
    "preserveAspectRatio",
    "enable-background",
  ].includes(name);

/**
 * Parse a viewBox attribute
 * @returns `[minX, minY, width, height]` or `undefined` if the value is invalid
 */
export const parseViewBox = (viewBox?: string) => {
  if (!viewBox) return undefined;

  const parts = viewBox.trim().split(/[\s,]+/).map(Number);

  if (parts.length !== 4 || !parts.every(Number.isFinite)) return undefined;

  if (parts[2] <= 0 || parts[3] <= 0) return undefined;

  return parts as [number, number, number, number];
};

const parseLength = (value?: string) => {
  if (!value || value.trim().endsWith("%")) return undefined;

  const parsed = toPx(value.trim());

  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

/**
 * Turn an SVG document into an icon, moving root presentation attributes to a wrapping `<g>`
 */
export const transformIcon = (svg: string) => {
  const svgObject = parseSync(svg);

  const attributes = svgObject.attributes ?? {};

  const viewBox = parseViewBox(attributes.viewBox);

  const [left, top, width, height] = viewBox ?? [
    0,
    0,
    parseLength(attributes.width) ?? DEFAULT_SIZE,
    parseLength(attributes.height) ?? DEFAULT_SIZE,
  ];

  const presentationAttributes = Object.fromEntries(
    Object.entries(attributes).filter(
      ([name]) => !isNonPresentationalAttribute(name)
    )
  );

  const children = svgObject.children as INode[];

  const body =
    Object.keys(presentationAttributes).length > 0
      ? stringify(
          {
            name: "g",
            type: "element",
            value: "",
            attributes: presentationAttributes,
            children,
          },
          { selfClose: false }
        )
      : children.map((child) => stringify(child, { selfClose: false })).join("");

  return {
    svg,
    body,
    width,
    height,
    left,
    top,
  };
};

let sharedParser: DOMParser | undefined;

/**
 * Share one DOMParser, a JSDOM instance per icon is slow and memory hungry
 */
const getParser = () => {
  if (!sharedParser) {
    const { window } = new JSDOM();
    sharedParser = new window.DOMParser();
  }

  return sharedParser;
};

/**
 * Create an SVG from the icon body
 * @param icon - The icon to create the SVG from
 * @returns The SVG
 */
export const createSvg = (icon: SvgSource) => {
  const viewBox = `${icon.left ?? 0} ${icon.top ?? 0} ${icon.width} ${icon.height}`;

  const dom = getParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${icon.body}</svg>`,
    "image/svg+xml"
  );

  return dom.documentElement.outerHTML;
};
