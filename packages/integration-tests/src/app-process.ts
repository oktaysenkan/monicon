import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);

export const repoRoot = path.resolve(
  path.dirname(require.resolve("../package.json")),
  "../..",
);

/** A command line of an app's own bundler, as its `package.json` scripts run it */
export type Command = {
  /** A binary in `node_modules/.bin`, or the absolute path of a script */
  bin: string;
  args: string[];
  env?: Record<string, string>;
};

export type Exit = { code: number | null; signal: NodeJS.Signals | null };

/**
 * Environment of every app, as a terminal gives it, without what vitest sets (such as
 * `NODE_ENV=test`). The preload answers the network requests of each process the app starts, and
 * nothing asks for input or telemetry.
 */
const appEnv = (): NodeJS.ProcessEnv => {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) =>
        name !== "NODE_ENV" && name !== "TEST" && !name.startsWith("VITEST"),
    ),
  );
  const preload = require.resolve("./preload.cjs");

  return {
    ...env,
    NODE_OPTIONS: [env.NODE_OPTIONS, `--require ${preload}`]
      .filter(Boolean)
      .join(" "),
    NO_COLOR: "1",
    FORCE_COLOR: "0",
    NEXT_TELEMETRY_DISABLED: "1",
    NUXT_TELEMETRY_DISABLED: "1",
    EXPO_NO_TELEMETRY: "1",
    EXPO_OFFLINE: "1",
  };
};

/** The script a binary links to, looked up from `cwd` up */
const resolveBin = (cwd: string, bin: string) => {
  if (path.isAbsolute(bin)) return bin;

  for (let dir = cwd; ; dir = path.dirname(dir)) {
    const link = path.join(dir, "node_modules/.bin", bin);

    if (fs.existsSync(link)) return fs.realpathSync(link);
    if (dir === repoRoot || dir === path.dirname(dir)) break;
  }

  throw new Error(`No "${bin}" binary is installed for ${cwd}`);
};

/** An app's bundler, run in its own process group so that it and its children can be killed */
export class AppProcess {
  private text = "";
  private readonly child: ChildProcess;
  readonly exited: Promise<Exit>;

  constructor(cwd: string, command: Command) {
    // Run the script with node itself, so the signals the test sends reach the bundler
    this.child = spawn(
      process.execPath,
      [resolveBin(cwd, command.bin), ...command.args],
      {
        cwd,
        env: { ...appEnv(), ...command.env },
        detached: true,
        // An open stdin, as in a terminal: a watching Rollup ends when its stdin does
        stdio: ["pipe", "pipe", "pipe"],
      },
    );

    this.child.stdout!.on("data", (chunk) => (this.text += chunk));
    this.child.stderr!.on("data", (chunk) => (this.text += chunk));

    this.exited = new Promise((resolve) => {
      this.child.on("exit", (code, signal) => resolve({ code, signal }));
    });
  }

  /** Everything the app has printed so far */
  get output() {
    return this.text;
  }

  /**
   * Wait until the output after `from` matches `pattern`
   * @returns Where the match ends, to wait for the next one from there
   */
  async waitForOutput(pattern: RegExp, { from = 0, timeout = 120_000 } = {}) {
    const deadline = Date.now() + timeout;
    let exit: Exit | undefined;

    void this.exited.then((value) => (exit = value));

    for (;;) {
      const match = pattern.exec(this.text.slice(from));

      if (match) return from + match.index + match[0].length;
      if (exit)
        throw this.error(
          `exited (${describeExit(exit)}) before printing ${pattern}`,
        );
      if (Date.now() > deadline)
        throw this.error(`printed no ${pattern} within ${timeout} ms`);

      await sleep(100);
    }
  }

  /** Wait for the app to exit by itself */
  async waitForExit(timeout: number) {
    const exit = await Promise.race([
      this.exited,
      sleep(timeout).then(() => null),
    ]);

    if (!exit) throw this.error(`did not exit within ${timeout} ms`);

    return exit;
  }

  /**
   * Send `signal` to every process of the app, as a process manager or the terminal does. Only the
   * main process can leave the others running: Nuxt's CLI doesn't pass SIGTERM to the Nuxt process
   * it forks, with or without Monicon.
   */
  signalAll(signal: NodeJS.Signals) {
    spawnSync("pkill", [
      `-${signal.replace(/^SIG/, "")}`,
      "-g",
      String(this.child.pid),
    ]);
  }

  /** Whether any process of the app's group, its own or one it started, is still running */
  isGroupRunning() {
    return spawnSync("pgrep", ["-g", String(this.child.pid)]).status === 0;
  }

  /** Kill the app and every process it started */
  kill() {
    spawnSync("pkill", ["-KILL", "-g", String(this.child.pid)]);
  }

  error(message: string) {
    return new Error(
      `The app ${message}. Its output:\n${this.text.slice(-6000)}`,
    );
  }
}

export const describeExit = (exit: Exit) =>
  exit.signal ? `signal ${exit.signal}` : `exit code ${exit.code}`;

export const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** Poll `check` until it returns true */
export const waitUntil = async (
  check: () => boolean,
  timeout: number,
  what: string,
) => {
  const deadline = Date.now() + timeout;

  while (!check()) {
    if (Date.now() > deadline)
      throw new Error(`Timed out after ${timeout} ms waiting for ${what}`);

    await sleep(100);
  }
};
