import fs from "node:fs";
import path from "node:path";
import { AppProcess, repoRoot, type Command } from "./app-process";
import { TestNetwork } from "./test-network";

/**
 * A project the test writes, inside the repository so it resolves the workspace's packages. The
 * packed-install test covers resolving them as npm installs them.
 */
export class TempProject {
  readonly dir: string;
  readonly network = new TestNetwork();
  private readonly processes: AppProcess[] = [];

  constructor(
    files: Record<string, string>,
    parent = path.join(repoRoot, "packages/integration-tests/.tmp"),
  ) {
    fs.mkdirSync(parent, { recursive: true });
    this.dir = fs.mkdtempSync(path.join(parent, "project-"));

    for (const [file, content] of Object.entries(files))
      this.write(file, content);
  }

  write(file: string, content: string) {
    fs.mkdirSync(path.dirname(path.join(this.dir, file)), { recursive: true });
    fs.writeFileSync(path.join(this.dir, file), content);
  }

  read(file: string) {
    return fs.readFileSync(path.join(this.dir, file), "utf8");
  }

  exists(file: string) {
    return fs.existsSync(path.join(this.dir, file));
  }

  /** Run `command` in `folder` of the project */
  start(command: Command, folder = "") {
    const app = new AppProcess(path.join(this.dir, folder), {
      ...command,
      env: { ...command.env, ...this.network.env },
    });

    this.processes.push(app);

    return app;
  }

  dispose() {
    for (const app of this.processes.splice(0)) app.kill();

    this.network.dispose();
    fs.rmSync(this.dir, { recursive: true, force: true });
  }
}
