// Where the titan plugins and their includes are, and which plugins are listed.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const ROOT = resolve(import.meta.dir, "../..");
export const SCRIPTING = join(ROOT, "game/tf/addons/sourcemod/scripting");
export const INCLUDE = join(SCRIPTING, "include");
export const VENDORED_PLUGINS = join(ROOT, "game/tf/addons/sourcemod/plugins");

export function listedPlugins(): string[] {
	return readFileSync(join(ROOT, "game/plugins.txt"), "utf8")
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l && !l.startsWith("#"));
}
