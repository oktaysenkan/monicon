import { describe, expect, it } from "vitest";
import { loadJSONCollection, loadRemoteCollection } from "../../src/loaders";
import { recordingLogger } from "../plugins/generate";

const icon = '<svg viewBox="0 0 24 24"><path d="M0 0h24"/></svg>';

/** A context whose `fetch` answers each URL with `answers[url]`, or rejects for a missing one */
const contextFor = (answers: Record<string, () => Response>) => {
  const { logger, messages } = recordingLogger();

  const fetch = (async (input: string) => {
    const answer = answers[input];

    if (!answer) throw new TypeError("fetch failed");

    return answer();
  }) as typeof globalThis.fetch;

  return { context: { fetch, logger }, warnings: () => messages("warn") };
};

/** A 200 response whose body fails while it is read */
const brokenBody = () =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.error(new TypeError("terminated"));
      },
    }),
  );

describe("loadRemoteCollection", () => {
  it("keeps the icons that load and warns about the others", async () => {
    const { context, warnings } = contextFor({
      "https://x.test/ok.svg": () => new Response(icon),
      "https://x.test/missing.svg": () => new Response("", { status: 404 }),
      "https://x.test/broken.svg": brokenBody,
      "https://x.test/text.svg": () => new Response("not an svg"),
    });

    const icons = await loadRemoteCollection({
      ok: "https://x.test/ok.svg",
      down: "https://x.test/down.svg",
      missing: "https://x.test/missing.svg",
      broken: { url: "https://x.test/broken.svg" },
      text: "https://x.test/text.svg",
    })(context);

    expect(icons).toEqual({ ok: icon });
    expect(warnings()).toEqual([
      'Request to "https://x.test/down.svg" failed.',
      'Request to "https://x.test/missing.svg" failed with status 404.',
      'Unable to parse response from "https://x.test/broken.svg".',
      'The response from "https://x.test/text.svg" is not a valid SVG.',
    ]);
  });
});

describe("loadJSONCollection", () => {
  it("keeps the valid SVGs of the collection", async () => {
    const { context, warnings } = contextFor({
      "https://x.test/icons.json": () =>
        Response.json({ ok: icon, text: "not an svg" }),
    });

    expect(
      await loadJSONCollection("https://x.test/icons.json")(context),
    ).toEqual({ ok: icon });
    expect(warnings()).toEqual([
      'The response from "https://x.test/icons.json" is not a valid SVG.',
    ]);
  });

  it.each([
    ["the request fails", {}, 'Request to "https://x.test/icons.json" failed.'],
    [
      "the status isn't ok",
      { "https://x.test/icons.json": () => new Response("", { status: 500 }) },
      'Request to "https://x.test/icons.json" failed with status 500.',
    ],
    [
      "the body isn't JSON",
      { "https://x.test/icons.json": () => new Response("{") },
      'Unable to parse response from "https://x.test/icons.json".',
    ],
  ])("returns no icons and warns when %s", async (_, answers, warning) => {
    const { context, warnings } = contextFor(answers);

    expect(
      await loadJSONCollection({ url: "https://x.test/icons.json" })(context),
    ).toEqual({});
    expect(warnings()).toEqual([warning]);
  });
});
