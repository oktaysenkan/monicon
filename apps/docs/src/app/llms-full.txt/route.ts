import { getLLMText, source } from "@/lib/source";

export const revalidate = false;

export async function GET() {
  // The current docs only: the 2.x pages under /docs/v2 would mix two APIs
  const scan = source
    .getPages()
    .filter((page) => page.slugs[0] !== "v2")
    .map(getLLMText);
  const scanned = await Promise.all(scan);

  return new Response(scanned.join("\n\n"));
}
