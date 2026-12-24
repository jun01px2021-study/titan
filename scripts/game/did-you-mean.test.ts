// "Did you mean !ready?" (titan-chat/didyoumean-pure.sp, #1959): every other name in its list leads
// to a player command that exists, and is no command itself. The rules have their own SourceMod test
// (tests/test-titan-chat-didyoumean.sp).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { allCommands } from "./docs-gen";

const FILE = "game/tf/addons/sourcemod/scripting/titan-chat/didyoumean-pure.sp";
const PAIR_RE = /^\t"(?<word>[a-z0-9_]+) (?<command>[a-z0-9_]+)",$/gmu;
/** Only the servers with Ultimate Mapchooser have this one as a command. */
const SOMETIMES = new Set(["rockthevote"]);

/** Commands of the server's own plugins, which allCommands() does not read. */
const SERVER_PLUGINS = "game/server/plugins";
const SERVER_OWN: Record<string, string> = {
	ready: "mvm_speedmode.sp",
	rtv: "rockthevote.sp",
};
const hasDescription = (command: string, plugin: string) =>
	new RegExp(`RegConsoleCmd\\("sm_${command}", \\w+, "[^"]+"`, "u").test(
		readFileSync(
			join(import.meta.dir, "..", "..", SERVER_PLUGINS, plugin),
			"utf8"
		)
	);

const source = readFileSync(join(import.meta.dir, "..", "..", FILE), "utf8");
const pairs = [...source.matchAll(PAIR_RE)].map((m) => ({
	command: m.groups?.command ?? "",
	word: m.groups?.word ?? "",
}));
const names = (commands: ReturnType<typeof allCommands>) =>
	new Set(commands.flatMap((c) => c.names.map((n) => n.replace("sm_", ""))));
const all = names(allCommands());
const player = names(
	allCommands().filter((c) => c.admin === null && c.help !== "")
);
for (const [command, plugin] of Object.entries(SERVER_OWN)) {
	if (hasDescription(command, plugin)) {
		player.add(command);
	}
}

describe("did you mean", () => {
	test("autoready leads to ready", () => {
		expect(pairs).toContainEqual({ command: "ready", word: "autoready" });
	});

	test("every other name leads to a player command with a description", () => {
		expect(pairs.length).toBeGreaterThan(20);
		expect(pairs.filter((p) => !player.has(p.command))).toEqual([]);
	});

	test("no other name is a command, and none is listed twice", () => {
		const words = pairs.map((p) => p.word);
		expect(words.filter((w) => all.has(w) && !SOMETIMES.has(w))).toEqual([]);
		expect(new Set(words).size).toBe(words.length);
	});
});
