// The !help guide's Key commands page (titan-players/help_pure.sp, #1192)
// and the "New players" table of the commands docs list the same commands
// with the same text. The menu reads each description from the command's
// registration at run time; docs-gen.ts reads the same registrations, so
// the table must quote them (a closing period dropped, as the menu does).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { allCommands, OUTPUTS } from "./docs-gen";

const ROOT = join(import.meta.dir, "..", "..");
const PURE = "game/tf/addons/sourcemod/scripting/titan-players/help_pure.sp";
const KEYS_RE = /g_sHelpKeys\[\]\[\] = \{(?<list>[^}]*)\}/u;
const NAME_RE = /"(?<name>[^"]+)"/gu;
const ROW_RE = /^\| `!(?<name>\w+)` \| (?<text>[^|]+) \|$/u;
const MENU_ROWS = 7;
const CLOSING_PERIOD_RE = /\.$/u;
/** MDX needs `<words>` written as `\<words\>`. */
const MDX_ESCAPE_RE = /\\(?=[<>])/gu;

function menuKeys(): string[] {
	const list = readFileSync(join(ROOT, PURE), "utf8").match(KEYS_RE)?.groups
		?.list;
	if (!list) {
		throw new Error(`${PURE}: g_sHelpKeys not found`);
	}
	return [...list.matchAll(NAME_RE)].map((m) => m.groups?.name ?? "");
}

function docsRows(): [string, string][] {
	const page = readFileSync(join(ROOT, OUTPUTS.commandsMdx), "utf8");
	const start = page.indexOf("## New players");
	const end = page.indexOf("\n## ", start + 1);
	if (start === -1 || end === -1) {
		throw new Error(`${OUTPUTS.commandsMdx}: no "New players" section`);
	}
	return page
		.slice(start, end)
		.split("\n")
		.map((line) => line.match(ROW_RE)?.groups)
		.filter((g) => g !== undefined)
		.map((g) => [`sm_${g.name}`, g.text.trim().replace(MDX_ESCAPE_RE, "")]);
}

describe("!help key commands", () => {
	const keys = menuKeys();
	const commands = allCommands();

	test("fit one page of the menu (keys 1-7)", () => {
		expect(keys.length).toBeGreaterThan(0);
		expect(keys.length).toBeLessThanOrEqual(MENU_ROWS);
	});

	test("the docs table lists the menu's commands in its order, with the registered descriptions", () => {
		const expected = keys.map((name): [string, string] => {
			const command = commands.find(
				(c) => c.admin === null && c.names.includes(name)
			);
			if (!command) {
				throw new Error(`${name} is not a player command of any plugin`);
			}
			return [name, command.help.replace(CLOSING_PERIOD_RE, "")];
		});
		expect(docsRows()).toEqual(expected);
	});
});
