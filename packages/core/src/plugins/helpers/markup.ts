export const decodeEntities = (text: string) =>
  text
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

const TEXT_PATTERN = /<!\[CDATA\[([\s\S]*?)\]\]>|>([^<]+)</g;

/**
 * Turn text containing braces, and CDATA sections, into JSX string expressions
 */
export const escapeJsxText = (markup: string) =>
  markup.replace(TEXT_PATTERN, (match, cdata, text) => {
    if (cdata !== undefined) return `{${JSON.stringify(cdata)}}`;

    if (!/[{}]/.test(text)) return match;

    return `>{${JSON.stringify(decodeEntities(text))}}<`;
  });

/**
 * Escape braces in text for Svelte, where `{...}` is an expression
 */
export const escapeSvelteText = (markup: string) => {
  let inStyle = false;

  return markup.replace(/(<[^>]*>)|([^<]+)/g, (match, tag, text) => {
    if (tag) {
      if (/^<style\b/i.test(tag) && !tag.endsWith("/>")) inStyle = true;
      else if (/^<\/style\b/i.test(tag)) inStyle = false;
      return match;
    }

    if (inStyle) return match;

    return text.replace(/\{/g, "&#123;").replace(/\}/g, "&#125;");
  });
};

/**
 * Convert markup to JSX, keeping text with braces that `htmlToJsx` would turn into comments
 */
export const convertWithProtectedText = (
  markup: string,
  convert: (markup: string) => string,
) => {
  const texts: string[] = [];

  const protectedMarkup = markup.replace(
    /(<style\b[^>]*>[\s\S]*?<\/style>)|>([^<]*[{}][^<]*)</g,
    (match, style, text) => {
      if (style) return match;

      texts.push(decodeEntities(text));

      return `>__MONICON_TEXT_${texts.length - 1}__<`;
    },
  );

  return convert(protectedMarkup).replace(
    /__MONICON_TEXT_(\d+)__/g,
    (_match, index) => `{${JSON.stringify(texts[Number(index)])}}`,
  );
};

/**
 * Escape markup for a JavaScript template literal
 */
export const escapeTemplateLiteral = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
