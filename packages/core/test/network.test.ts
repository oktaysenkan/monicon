import { describe, expect, it } from "vitest";
import {
  captureConsole,
  createProject,
  fakeIconify,
  useFakeIconify,
} from "@monicon/test-utils";
import { bootstrap, isMoniconError } from "../src";
import { loadRemoteCollection } from "../src/loaders";
import { svg } from "../src/plugins";

const generate = (options: Parameters<typeof bootstrap>[0]) =>
  bootstrap({ plugins: [svg({ outputPath: "out" })], ...options });

describe("network resilience", () => {
  useFakeIconify();

  it("generates the icons when a request fails twice and then succeeds", async () => {
    captureConsole();
    const project = await createProject();
    fakeIconify.state.failStatus = 502;
    fakeIconify.state.failTimes = 2;

    await generate({ icons: ["mdi:home"] });

    expect(fakeIconify.state.calls).toHaveLength(3);
    expect(await project.exists("out/mdi/home.svg")).toBe(true);
  });

  it("rejects with IconSetFetchError and the status when every attempt fails", async () => {
    captureConsole();
    await createProject();
    fakeIconify.state.failStatus = 503;

    const error = await generate({ icons: ["mdi:home"] }).catch(
      (error: unknown) => error,
    );

    expect(isMoniconError(error)).toBe(true);
    expect(error).toMatchObject({ name: "IconSetFetchError", status: 503 });
    expect(fakeIconify.state.calls).toHaveLength(3);
  });

  it("fails on the first error with retries: 0", async () => {
    captureConsole();
    await createProject();
    fakeIconify.state.failStatus = 502;
    fakeIconify.state.failTimes = 1;

    await expect(
      generate({ icons: ["mdi:home"], network: { retries: 0 } }),
    ).rejects.toMatchObject({
      name: "IconSetFetchError",
      status: 502,
    });
    expect(fakeIconify.state.calls).toHaveLength(1);
  });

  it("times out a request that hangs, aborting it", async () => {
    captureConsole();
    await createProject();
    fakeIconify.state.hang = true;

    const error = await generate({
      collections: ["mdi"],
      network: { retries: 0, timeout: 50 },
    }).catch((error: unknown) => error);

    expect(error).toMatchObject({ name: "IconSetFetchError", status: null });
    expect((error as Error).message).toContain("timed out after 50 ms");
    expect(fakeIconify.state.aborted).toHaveLength(1);
  });

  it("times out a collection whose download stalls after the headers, aborting it", async () => {
    captureConsole();
    await createProject();
    fakeIconify.state.stallBody = true;

    const error = await generate({
      collections: ["mdi"],
      network: { retries: 1, timeout: 50 },
    }).catch((error: unknown) => error);

    expect(error).toMatchObject({ name: "IconSetFetchError", status: null });
    expect((error as Error).message).toContain("timed out after 50 ms");
    expect(fakeIconify.state.calls).toHaveLength(2);
    expect(fakeIconify.state.aborted).toHaveLength(2);
  });

  it("doesn't retry an unknown collection", async () => {
    const output = captureConsole();
    await createProject();

    await generate({ collections: ["not-a-collection"] });

    expect(fakeIconify.state.calls).toHaveLength(1);
    expect(output.warnings()).toContain(
      'Unknown icon collection "not-a-collection"',
    );
  });

  it("gives loaders a fetch with the same retries", async () => {
    const output = captureConsole();
    await createProject();
    fakeIconify.state.failStatus = 502;
    fakeIconify.state.failTimes = 2;

    await generate({
      loaders: {
        remote: loadRemoteCollection({
          home: "https://api.iconify.design/mdi.json?icons=home",
        }),
      },
    });

    expect(fakeIconify.state.calls).toHaveLength(3);
    // The third attempt got the JSON answer, which isn't an SVG, rather than the 502
    expect(output.warnings()).toContain("is not a valid SVG");
    expect(output.warnings()).not.toContain("status 502");
  });
});
