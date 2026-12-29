import { execFileSync } from "node:child_process";
import path from "node:path";

export default function setup() {
  execFileSync(process.execPath, [path.join(process.cwd(), "scripts", "build-bible-chunks.mjs")], { stdio: "ignore" });
}
