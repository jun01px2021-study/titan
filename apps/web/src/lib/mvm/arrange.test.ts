import { describe, expect, test } from "bun:test";

import {
	duplicatePiece,
	duplicateSpawns,
	moveGroup,
	moveSpawns,
	moveToNewWave,
	pieceBeside,
} from "./arrange";
import {
	type Mission,
	newMission,
	newWave,
	newWaveSpawn,
	type WaveSpawn,
} from "./mission";

const squad = (name: string, waitForAllDead = ""): WaveSpawn => ({
	...newWaveSpawn(),
	id: name,
	name,
	waitForAllDead,
});
const MISSION: Mission = {
	...newMission(),
	waves: [
		{
			...newWave(),
			id: "one",
			spawns: [squad("a"), squad("b", "a"), squad("c", "b"), squad("d", "x")],
		},
		{ ...newWave(), id: "two", spawns: [squad("e"), squad("f")] },
	],
};
const names = ({ waves }: Mission) =>
	waves.map(({ spawns }) => spawns.map(({ name }) => name).join(""));
const waits = ({ waves }: Mission, at: number) =>
	waves[at]?.spawns.map(({ waitForAllDead }) => waitForAllDead);

describe("moving squads together", () => {
	test("to another wave: at its end, or at a place", () => {
		const both = new Set(["b", "c"]);
		expect(names(moveSpawns(MISSION, both, { waveId: "two" }))).toEqual([
			"ad",
			"efbc",
		]);
		expect(names(moveSpawns(MISSION, both, { at: 1, waveId: "two" }))).toEqual([
			"ad",
			"ebcf",
		]);
	});

	test("a wait stays only when the squad it is for comes along", () => {
		const moved = moveSpawns(MISSION, new Set(["b", "c"]), { waveId: "two" });
		expect(waits(moved, 1)).toEqual(["", "", "", "b"]);
	});

	test("inside the wave the waits stay as they are", () => {
		const moved = moveSpawns(MISSION, new Set(["a", "d"]), {
			at: 1,
			waveId: "one",
		});
		expect(names(moved)).toEqual(["badc", "ef"]);
		expect(waits(moved, 0)).toEqual(["a", "", "x", "b"]);
		expect(moved.waves[1]).toEqual(MISSION.waves[1]);
	});

	test("to a wave that is not there: nothing happens", () => {
		expect(moveSpawns(MISSION, new Set(["a"]), { waveId: "no" })).toBe(MISSION);
	});

	test("to a new wave, which has only them", () => {
		const { mission, waveId } = moveToNewWave(MISSION, new Set(["a", "e"]));
		expect(names(mission)).toEqual(["bcd", "f", "ae"]);
		expect(mission.waves[2]?.id).toBe(waveId);
	});
});

describe("dragging one of a group", () => {
	const LIST = [..."abcde"].map((id) => ({ id }));
	const moved = (ids: string, from: number, to: number) =>
		moveGroup(LIST, new Set(ids), from, to)
			.map(({ id }) => id)
			.join("");

	test("the group lands together where the one lands", () => {
		expect(moved("bd", 1, 4)).toBe("acebd");
		expect(moved("bd", 3, 0)).toBe("bdace");
	});

	test("a step goes past the next one that is not in it", () => {
		expect(moved("bc", 1, 2)).toBe("adbce");
		expect(moved("bc", 2, 1)).toBe("bcade");
		expect(moved("ab", 1, 0)).toBe("abcde");
	});
});

test("copies come after the last of them, with ids of their own", () => {
	const { copies, mission } = duplicateSpawns(MISSION, new Set(["a", "c"]));
	expect(names(mission)).toEqual(["abcacd", "ef"]);
	expect(mission.waves[0]?.spawns.slice(3, 5).map(({ id }) => id)).toEqual(
		copies
	);
	expect(new Set([...copies, "a", "c"]).size).toBe(4);
});

describe("one piece", () => {
	test("a copy of a squad or a wave comes right after it", () => {
		const squadCopy = duplicatePiece(MISSION, { id: "b", kind: "spawn" });
		expect(names(squadCopy.mission)).toEqual(["abbcd", "ef"]);
		expect(squadCopy.copy?.id).toBe(squadCopy.mission.waves[0]?.spawns[2]?.id);
		const waveCopy = duplicatePiece(MISSION, { id: "one", kind: "wave" });
		expect(names(waveCopy.mission)).toEqual(["abcd", "abcd", "ef"]);
		expect(waveCopy.copy).toEqual({
			id: waveCopy.mission.waves[1]?.id ?? "",
			kind: "wave",
		});
		expect(waveCopy.copy?.id).not.toBe("one");
	});

	test("one that is gone has no copy", () => {
		const gone = duplicatePiece(MISSION, { id: "x", kind: "wave" });
		expect(gone.copy).toBeNull();
		expect(names(gone.mission)).toEqual(names(MISSION));
	});

	test("the one beside it: after, else before, in its own list", () => {
		const beside = (id: string, kind: "spawn" | "wave") =>
			pieceBeside(MISSION, { id, kind })?.id;
		expect(beside("a", "spawn")).toBe("b");
		expect(beside("d", "spawn")).toBe("c");
		expect(beside("one", "wave")).toBe("two");
		expect(beside("two", "wave")).toBe("one");
		expect(beside("x", "spawn")).toBeUndefined();
	});
});
