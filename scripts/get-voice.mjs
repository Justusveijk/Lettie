/**
 * Fetches the speech model that reads answers aloud (Supertonic 3, 145 MB) into voice-model/.
 * Runs before every build. Without it the app still works: people then hear their phone's own voice.
 * That is why a failed download warns instead of stopping the build.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const NAME = "sherpa-onnx-supertonic-3-tts-int8-2026-05-11";
const URL = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${NAME}.tar.bz2`;
const SHA256 = "82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427";
const DIR = "voice-model";

async function get() {
  if (existsSync(join(DIR, "vocoder.int8.onnx"))) return console.log("Voice: already here.");
  const res = await fetch(URL, { signal: AbortSignal.timeout(180_000) });
  if (!res.ok) throw new Error(`download answered ${res.status}`);
  const file = Buffer.from(await res.arrayBuffer());
  const got = createHash("sha256").update(file).digest("hex");
  if (got !== SHA256) throw new Error(`the file is not the one we checked (sha256 ${got})`);

  const tmp = `${DIR}.tmp`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp);
  writeFileSync(join(tmp, "voice.tar.bz2"), file);
  const tar = spawnSync("tar", ["xjf", "voice.tar.bz2"], { cwd: tmp, stdio: "inherit" });
  if (tar.status !== 0) throw new Error("could not unpack the download");
  rmSync(DIR, { recursive: true, force: true });
  renameSync(join(tmp, NAME), DIR);
  rmSync(tmp, { recursive: true, force: true });
  console.log("Voice: ready.");
}

get().catch((err) => {
  console.warn(`WARNING: no Lettie voice in this build, people will hear their phone's own voice. ${err.message}`);
});
