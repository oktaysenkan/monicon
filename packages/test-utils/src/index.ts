import { createFixture, type FileTree } from "fs-fixture";
import { beforeEach, onTestFinished, vi } from "vitest";
import fakeIconify from "./fake-iconify.cjs";

export { fakeIconify };

/** Answer Iconify requests from `@iconify/json` instead of the network */
export const useFakeIconify = () => {
  beforeEach(() => {
    fakeIconify.reset();
    vi.stubGlobal("fetch", fakeIconify.fakeFetch);
  });
};

/** Create a temporary project and use it as the working directory for the current test */
export const createProject = async (files?: FileTree) => {
  const fixture = await createFixture(files);
  const previousCwd = process.cwd();

  process.chdir(fixture.path);

  onTestFinished(async () => {
    process.chdir(previousCwd);
    await fixture.rm();
  });

  return fixture;
};

/** Silence and capture console output for the rest of the current test */
export const captureConsole = () => {
  const spies = {
    log: vi.spyOn(console, "log").mockImplementation(() => undefined),
    warn: vi.spyOn(console, "warn").mockImplementation(() => undefined),
    error: vi.spyOn(console, "error").mockImplementation(() => undefined),
  };

  const text = (spy: (typeof spies)[keyof typeof spies]) =>
    spy.mock.calls.map((args) => args.map(String).join(" ")).join("\n");

  return {
    logs: () => text(spies.log),
    warnings: () => text(spies.warn),
    errors: () => text(spies.error),
  };
};

/** Record unhandled promise rejections for the rest of the current test */
export const trackUnhandledRejections = () => {
  const listener = vi.fn();

  process.on("unhandledRejection", listener);

  onTestFinished(() => {
    process.off("unhandledRejection", listener);
  });

  return listener;
};
