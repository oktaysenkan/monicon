/**
 * A config file in every format Monicon reads, listing `icons`: its files, keyed by path. TypeScript
 * configs use a type assertion, so loading them without transpiling fails.
 */
export type ConfigFormat = {
  file: string;
  files: (icons: string[]) => Record<string, string>;
  /** Loaded with `import()` */
  esModule?: boolean;
};

const json = (icons: string[]) => JSON.stringify({ icons });
const yaml = (icons: string[]) =>
  `icons:\n${icons.map((icon) => `  - "${icon}"\n`).join("")}`;
const commonJs = (icons: string[]) =>
  `module.exports = { icons: ${JSON.stringify(icons)} };`;
const esModule = (icons: string[]) =>
  `export default { icons: ${JSON.stringify(icons)} };`;
const typeScript = (icons: string[]) =>
  `export default { icons: ${JSON.stringify(icons)} as string[] };`;
const commonTypeScript = (icons: string[]) =>
  `module.exports = { icons: ${JSON.stringify(icons)} as string[] };`;

/** Each format, under the name `monicon.config.<extension>` */
const extensions: Array<[string, (icons: string[]) => string]> = [
  ["js", commonJs],
  ["cjs", commonJs],
  ["mjs", esModule],
  ["ts", typeScript],
  ["cts", commonTypeScript],
  ["mts", typeScript],
  ["json", json],
  ["yaml", yaml],
  ["yml", yaml],
];

const single = (
  file: string,
  content: (icons: string[]) => string,
): ConfigFormat => ({
  file,
  files: (icons) => ({ [file]: content(icons) }),
  esModule: file.endsWith(".mjs"),
});

export const configFormats: ConfigFormat[] = [
  ...extensions.map(([extension, content]) =>
    single(`monicon.config.${extension}`, content),
  ),
  ...extensions.map(([extension, content]) =>
    single(`.moniconrc.${extension}`, content),
  ),
  ...extensions.map(([extension, content]) =>
    single(`.config/moniconrc.${extension}`, content),
  ),
  single(".moniconrc", yaml),
  single(".config/moniconrc", json),
  {
    file: 'monicon.config.js in a "type": "module" package',
    files: (icons) => ({
      "package.json": '{ "type": "module" }',
      "monicon.config.js": esModule(icons),
    }),
    esModule: true,
  },
  {
    file: 'the "monicon" key of package.json',
    files: (icons) => ({
      "package.json": JSON.stringify({ name: "app", monicon: { icons } }),
    }),
  },
];

/** The file of a format that holds the icons, to edit */
export const configPath = (format: ConfigFormat) =>
  Object.keys(format.files([])).find((file) => file !== "package.json") ??
  "package.json";
