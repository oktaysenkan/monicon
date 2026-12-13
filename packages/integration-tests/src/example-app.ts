import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { AppProcess, repoRoot, type Command } from "./app-process";
import { TestNetwork } from "./test-network";

/** An example app, and how its bundler runs it */
export type Framework = {
  name: string;
  /** The app's folder under `examples/` */
  example: string;
  /** The app's Monicon config file */
  config: string;
  /** Where the app's config writes the icons, and the extension it gives them */
  output: string;
  extension: string;
  build: Command;
  /**
   * What the app's build script runs before `build`. Metro loads its config synchronously, so it
   * can't wait for Monicon: React Native apps generate the icons with the CLI first.
   */
  prebuild?: Command;
  dev: Command;
  /** A page to request, for a dev server that runs Monicon only once it compiles a page */
  devPage?: string;
};

/** Paths under `dir` that git lists as changed or untracked, relative to the repository */
const changedFiles = (dir: string) => {
  const status = spawnSync(
    "git",
    ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", dir],
    { cwd: repoRoot, encoding: "utf8" },
  );

  return new Map(
    status.stdout
      .split("\0")
      .filter(Boolean)
      .map((entry) => [entry.slice(3), entry.slice(0, 2)] as const),
  );
};

/** Every file under `dir`, by its path relative to `dir`, read byte for byte as latin1 */
const readTree = (dir: string): Map<string, string> => {
  if (!fs.existsSync(dir)) return new Map();

  return new Map(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const file = path.join(entry.parentPath, entry.name);

        return [path.relative(dir, file), fs.readFileSync(file, "latin1")];
      }),
  );
};

/**
 * An example app the tests run in place. `save()` remembers its files and `restore()` puts them
 * back, so the tests leave the generated icons and the config as git has them.
 */
export class ExampleApp {
  readonly dir: string;
  /** The network the app's processes see; Iconify is up until a test takes it down */
  readonly network = new TestNetwork();
  private readonly processes: AppProcess[] = [];
  private changedBefore = new Map<string, string>();
  private savedConfig = "";
  private savedIcons = new Map<string, string>();

  constructor(readonly framework: Framework) {
    this.dir = path.join(repoRoot, "examples", framework.example);
  }

  private get configPath() {
    return path.join(this.dir, this.framework.config);
  }

  private get outputPath() {
    return path.join(this.dir, this.framework.output);
  }

  start(command: Command) {
    const app = new AppProcess(this.dir, {
      ...command,
      env: { ...command.env, ...this.network.env },
    });

    this.processes.push(app);

    return app;
  }

  /** Kill every process the tests started */
  killAll() {
    for (const app of this.processes.splice(0)) app.kill();
  }

  save() {
    this.changedBefore = changedFiles(this.dir);
    this.savedConfig = fs.readFileSync(this.configPath, "utf8");
    this.savedIcons = readTree(this.outputPath);
  }

  /** Put back the config as `save()` found it */
  resetConfig() {
    fs.writeFileSync(this.configPath, this.savedConfig);
  }

  restore() {
    this.killAll();
    this.resetConfig();
    this.network.dispose();

    fs.rmSync(this.outputPath, { recursive: true, force: true });

    for (const [file, content] of this.savedIcons) {
      fs.mkdirSync(path.dirname(path.join(this.outputPath, file)), {
        recursive: true,
      });
      fs.writeFileSync(path.join(this.outputPath, file), content, "latin1");
    }

    // Files the bundler changed that were clean before, such as a regenerated `next-env.d.ts`
    for (const [file, status] of changedFiles(this.dir)) {
      if (this.changedBefore.has(file)) continue;

      if (status === "??")
        fs.rmSync(path.join(repoRoot, file), { force: true });
      else spawnSync("git", ["checkout", "--", file], { cwd: repoRoot });
    }
  }

  removeIcons() {
    fs.rmSync(this.outputPath, { recursive: true, force: true });
  }

  /** The icons the config lists, such as `mdi:home` */
  configuredIcons() {
    const list =
      /icons:\s*\[([^\]]*)\]/.exec(
        fs.readFileSync(this.configPath, "utf8"),
      )?.[1] ?? "";

    return [...list.matchAll(/["']([a-z0-9-]+:[a-z0-9-]+)["']/g)].map(
      (match) => match[1],
    );
  }

  /** The configured icons that have no generated file */
  missingIcons(icons = this.configuredIcons()) {
    return icons.filter((icon) => !fs.existsSync(this.iconFile(icon)));
  }

  iconFile(icon: string) {
    const [prefix, name] = icon.split(":");

    return path.join(
      this.outputPath,
      prefix,
      `${name}${this.framework.extension}`,
    );
  }

  /** Add an icon to the config's list, as a user would while the dev server runs */
  addIconToConfig(icon: string) {
    const config = fs.readFileSync(this.configPath, "utf8");

    fs.writeFileSync(
      this.configPath,
      config.replace(/icons:\s*\[/, `$&\n    "${icon}",`),
    );
  }
}
