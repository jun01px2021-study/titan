// Where the tests read Slender Fortress: the source that
// game/scripts/fetch-sf2.sh takes from titan's fork at the commit pinned in
// game/server/plugins/slender/fork.env (#1737). Without it, or with the source
// of another commit, a test that imports this fails and says what to run.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(import.meta.dir, "../../game/server/plugins/slender");
const PIN = /^SF2_COMMIT=([0-9a-f]{40})\r?$/mu;

/** The source folder, relative to `game/`. */
export const SLENDER = "server/plugins/slender/source";

const pinned = PIN.exec(readFileSync(join(DIR, "fork.env"), "utf8"))?.[1];
const stamp = join(DIR, "source/.commit");
const fetched = existsSync(stamp) ? readFileSync(stamp, "utf8").trim() : "none";
if (!pinned || fetched !== pinned) {
	throw new Error(
		`Slender Fortress source: ${fetched} here, ${pinned ?? "no commit"} in fork.env. Run game/scripts/fetch-sf2.sh first.`
	);
}
