/**
 * Inject the framework's props syntax into the root `<svg>` element eg: `{...props}`
 * @param code - The code containing the `<svg>` element
 * @param props - The props syntax to inject
 * @returns The code with the props injected
 */
export const injectProps = (code: string, props: string) =>
  code.replace(
    /<svg\b([^>]*?)(\s*\/?>)/,
    (_match, attributes, end) =>
      `<svg${attributes} ${props}${end.trim() === "/>" ? " />" : ">"}`,
  );
