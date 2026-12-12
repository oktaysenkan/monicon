import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type IconifyState = "up" | "down" | "hang";

/**
 * The network the apps of a test see, through the preload: a file it reads on every request, so
 * Iconify can go down while an app runs
 */
export class TestNetwork {
  private readonly file = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "monicon-network-")),
    "network.json",
  );

  /** The environment that points an app's preload at this network */
  readonly env = { MONICON_TEST_NETWORK: this.file };

  setIconify(iconify: IconifyState) {
    fs.writeFileSync(this.file, JSON.stringify({ iconify }));
  }

  dispose() {
    fs.rmSync(path.dirname(this.file), { recursive: true, force: true });
  }
}
