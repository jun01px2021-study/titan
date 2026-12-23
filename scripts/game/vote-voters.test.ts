// Bots never vote and never count in one (#1733): every place our plugins start
// a vote gets a list of people only. A bot in that list answers nothing, but the
// panel counts it and the vote runs its full time. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const GAME = join(import.meta.dir, "..", "..", "game");
const TITAN = "tf/addons/sourcemod/scripting";
const PLUGINS = "server/plugins";
const START = /(?<!native bool )\b(?:NativeVotes_Display|VoteMenu)\(/gu;
const NO_BOTS =
	/\b(?:IsFakeClient\((?:i|client)\)|(?:Vote_IsVoter|Admin_IsHuman|Player_IsDefender)\(i\))/u;

const read = (rel: string) =>
	readFileSync(join(GAME, rel), "utf8").replaceAll("\r\n", "\n");

/** The body of a function that starts at column 0, up to its closing brace. */
function body(rel: string, name: string): string {
	const source = read(rel);
	const head = new RegExp(
		`^[^\\s/#*][^\\n;]*\\b${name}\\([^;]*?\\)\\n\\{`,
		"mu"
	);
	const at = source.search(head);
	expect(at, `${name} in ${rel}`).toBeGreaterThanOrEqual(0);
	return source.slice(at, source.indexOf("\n}", at));
}

/** Which function fills the voter list of each file that starts a vote. */
const VOTERS: Record<string, [file: string, name: string][]> = {
	[`${TITAN}/titan-admin/extend.sp`]: [
		[`${TITAN}/titan-admin/extend.sp`, "Admin_ExtendVote"],
		[`${TITAN}/titan-admin/globals.sp`, "Admin_IsHuman"],
	],
	[`${TITAN}/titan-mvm/chaos.sp`]: [
		[`${TITAN}/titan-mvm/chaos.sp`, "Chaos_Voters"],
	],
	[`${TITAN}/titan-mvm/fast.sp`]: [
		[`${TITAN}/titan-mvm/fast.sp`, "Command_FastMode"],
	],
	[`${TITAN}/titan-mvm/mods-menu.sp`]: [
		[`${TITAN}/titan-mvm/mods-menu.sp`, "Mods_StartVote"],
	],
	[`${TITAN}/titan-mvm/vote.sp`]: [
		[`${TITAN}/titan-mvm/vote.sp`, "Vote_Start"],
		[`${TITAN}/titan-mvm/globals.sp`, "Mvm_IsHuman"],
	],
	[`${PLUGINS}/mvm_speedmode/vote.sp`]: [
		[`${PLUGINS}/mvm_speedmode/vote.sp`, "Vote_Start"],
		[`${PLUGINS}/mvm_speedmode.sp`, "Player_IsDefender"],
	],
	[`${PLUGINS}/slender/sf2.sp`]: [
		[`${PLUGINS}/slender/sf2.sp`, "Timer_RoundStart"],
	],
	[`${PLUGINS}/slender/sf2/specialround.sp`]: [
		[`${PLUGINS}/slender/sf2/specialround.sp`, "SpecialCreateVote"],
	],
	[`${PLUGINS}/umc/umc-core.sp`]: [
		[`${PLUGINS}/umc/include/umc_utils.inc`, "GetClientsWithFlags"],
	],
};

const sources = [TITAN, PLUGINS].flatMap((dir) =>
	readdirSync(join(GAME, dir), { recursive: true, encoding: "utf8" })
		.map((file) => `${dir}/${file.replaceAll("\\", "/")}`)
		.filter((file) => file.endsWith(".sp") && !file.includes("/legacy/"))
);

describe("bots in votes (#1733)", () => {
	test("every plugin that starts a vote is listed here", () => {
		const starters = sources.filter((file) => read(file).match(START));
		expect(starters.sort()).toEqual(Object.keys(VOTERS).sort());
	});

	test("the voter lists leave bots out", () => {
		for (const [file, name] of Object.values(VOTERS).flat()) {
			expect(body(file, name), `${name} in ${file}`).toMatch(NO_BOTS);
		}
	});

	test("the ready-made list of everybody leaves them out too", () => {
		const include = `${PLUGINS}/include/nativevotes.inc`;
		expect(body(include, "NativeVotes_DisplayToAll")).toMatch(NO_BOTS);
	});

	test("Slender: no special round vote without voters, and Nightmare asks people only", () => {
		const vote = body(
			`${PLUGINS}/slender/sf2/specialround.sp`,
			"SpecialCreateVote"
		);
		expect(vote.indexOf("if (total == 0)")).toBeGreaterThan(0);
		expect(vote.indexOf("if (total == 0)")).toBeLessThan(
			vote.indexOf("NativeVotes_Display(")
		);
		expect(
			body(`${PLUGINS}/slender/sf2/menus.sp`, "Menu_VoteDifficulty")
		).toMatch(NO_BOTS);
	});
});
