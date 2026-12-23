// A won Machine Attacks episode is one finished mission (titantf/titan#1789): only the map's own ask
// for the next episode ends one, and it is paid and stored once. Source pins; the verdict itself is
// tested in SourceMod (tests/test-titan-mvm-episode.sp). `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const GAME = join(import.meta.dir, "..", "..", "game");
const SCRIPTING = "tf/addons/sourcemod/scripting";
const read = (rel: string) =>
	readFileSync(join(GAME, rel), "utf8").replaceAll("\r\n", "\n");
// A SourcePawn function from its head to its closing brace.
const body = (source: string, head: string) => {
	const at = source.indexOf(head);
	expect(at).toBeGreaterThan(-1);
	return source.slice(at, source.indexOf("\n}\n", at));
};
const FORWARD_CALL = /Call_StartForward\(.*/gu;
const ENDED_CALL = /EpisodeEnded\(text.*/gu;

describe("a won Machine Attacks episode (#1789)", () => {
	// A vote and an admin's map change go through Timer_Change, or not through the plugin at all.
	test("titan-episodes tells an ended episode only for the map's own ask", () => {
		const source = read("server/plugins/titan-episodes.sp");
		expect(source.match(FORWARD_CALL)).toEqual([
			"Call_StartForward(g_hEnded);",
		]);
		expect(body(source, "void EpisodeEnded(")).toContain(
			"Call_StartForward(g_hEnded);"
		);
		expect(source.match(ENDED_CALL)).toHaveLength(1);
		// Episode 14 asks for itself after a lost round.
		expect(body(source, "public MRESReturn OnAcceptInput(")).toContain(
			"if (g_hChange == null && !StrEqual(asked, here))"
		);
	});

	test("its last wave is stored before the mission", () => {
		const ended = body(
			read(`${SCRIPTING}/titan-mvm/episode.sp`),
			"public void TitanEpisodes_OnEnded()"
		);
		const wave = ended.indexOf("Novus_EndWave(true);");
		expect(wave).toBeGreaterThan(-1);
		expect(wave).toBeLessThan(ended.indexOf("event.Fire(true);"));
	});

	test("both signals in one run count once", () => {
		// TF2's own event after ours is blocked.
		expect(
			body(
				read(`${SCRIPTING}/titan-mvm/episode.sp`),
				"public Action Episode_OnMissionComplete("
			)
		).toContain("if (s_bEpisodeCounted && !s_bEpisodeEnding)");
		// TF2's own event first: the run is closed, so the ask finds none.
		expect(
			body(
				read(`${SCRIPTING}/titan-mvm/novus.sp`),
				"public void Event_MissionComplete("
			)
		).toContain("g_sSessionKey[0] = '\\0';");
	});

	test("nothing is paid for a map change any more", () => {
		for (const file of ["titan-economy/progression.sp", "titan-law/mvm.sp"]) {
			expect(read(`${SCRIPTING}/${file}`)).not.toContain('"changelevel"');
		}
	});
});
