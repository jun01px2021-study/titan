import { describe, expect, test } from "bun:test";

import {
	type Clip,
	type PieceRef,
	pastePieces,
	piecesLabel,
	piecesOf,
	readPieces,
	withoutPieces,
	writePieces,
} from "./clipboard";
import {
	type Mission,
	newBot,
	newMission,
	newMissionEntry,
	newWave,
	newWaveSpawn,
	type WaveSpawn,
} from "./mission";
import { exportPop } from "./pop-export";

const boss = newBot();
const first: WaveSpawn = { ...newWaveSpawn(), name: "first" };
const second: WaveSpawn = {
	...newWaveSpawn(),
	extra: [{ key: "FirstSpawnWarningSound", value: "vo/a b.mp3" }],
	name: "second",
	spawner: { ...boss, template: "Boss" },
	waitForAllDead: "first",
};
const SOURCE: Mission = {
	...newMission(),
	missions: [newMissionEntry()],
	templates: [
		{ key: "Boss", value: [{ key: "Health", value: "5000" }] },
		{ key: "Unused", value: [{ key: "Health", value: "1" }] },
	],
	waves: [{ ...newWave(), spawns: [first, second] }, newWave()],
};
const [WAVE] = SOURCE.waves;
const [ENTRY] = SOURCE.missions;
const spawnRef = ({ id }: WaveSpawn): PieceRef => ({ id, kind: "spawn" });

function copied(refs: readonly PieceRef[]): Clip {
	const result = readPieces(writePieces(SOURCE, piecesOf(SOURCE, refs)));
	if (!result.ok) {
		throw new Error(result.error);
	}
	return result.clip;
}

const errorOf = (text: string) => {
	const result = readPieces(text);
	return result.ok ? null : result.error;
};

describe("copy and paste", () => {
	test("a whole mission's pieces come back the same in an empty one", () => {
		const clip = copied([
			...SOURCE.waves.map(({ id }) => ({ id, kind: "wave" }) as const),
			{ id: ENTRY?.id ?? "", kind: "entry" },
		]);
		const empty: Mission = {
			...SOURCE,
			missions: [],
			templates: [],
			waves: [],
		};
		const pasted = pastePieces(empty, clip, { waveId: undefined }).mission;
		expect(exportPop(pasted)).toBe(
			exportPop({ ...SOURCE, templates: SOURCE.templates.slice(0, 1) })
		);
	});

	test("squads go into the open wave after the picked one, with new ids", () => {
		const clip = copied([spawnRef(second)]);
		const result = pastePieces(SOURCE, clip, {
			after: first.id,
			waveId: WAVE?.id,
		});
		const spawns = result.mission.waves[0]?.spawns ?? [];
		expect(spawns.map(({ name }) => name)).toEqual([
			"first",
			"second",
			"second",
		]);
		expect(new Set(spawns.map(({ id }) => id)).size).toBe(3);
		expect(result.first).toEqual({ id: spawns[1]?.id ?? "", kind: "spawn" });
		expect(result.waveId).toBe(WAVE?.id);
	});

	test("a wait for a squad that is not there is dropped", () => {
		const wave = newWave();
		const into: Mission = { ...newMission(), waves: [wave] };
		const waits = (refs: PieceRef[]) =>
			pastePieces(into, copied(refs), { waveId: wave.id })
				.mission.waves[0]?.spawns.slice(1)
				.map(({ waitForAllDead }) => waitForAllDead);
		expect(waits([spawnRef(second)])).toEqual([""]);
		expect(waits([spawnRef(first), spawnRef(second)])).toEqual(["", "first"]);
	});

	test("the templates of the robots come along, once", () => {
		const into: Mission = { ...newMission(), bases: [], waves: [newWave()] };
		const clip = copied([spawnRef(second)]);
		const once = pastePieces(into, clip, { waveId: into.waves[0]?.id }).mission;
		const twice = pastePieces(once, clip, {
			waveId: into.waves[0]?.id,
		}).mission;
		expect(twice.templates.map(({ key }) => key)).toEqual(["Boss"]);
		expect(twice.bases).toEqual(SOURCE.bases);
	});

	test("squads pasted into a mission without waves make one", () => {
		const into: Mission = { ...newMission(), waves: [] };
		const { mission, waveId } = pastePieces(into, copied([spawnRef(first)]), {
			waveId: undefined,
		});
		expect(mission.waves).toHaveLength(1);
		expect(waveId).toBe(mission.waves[0]?.id);
	});

	test("cut takes only the pieces out", () => {
		const left = withoutPieces(SOURCE, [
			spawnRef(first),
			{ id: ENTRY?.id ?? "", kind: "entry" },
		]);
		expect(left.waves[0]?.spawns).toEqual([second]);
		expect(left.waves[1]).toBe(SOURCE.waves[1] as (typeof SOURCE.waves)[0]);
		expect(left.missions).toEqual([]);
	});

	test("says what is copied", () => {
		const refs = [spawnRef(first), spawnRef(second)];
		expect(piecesLabel(piecesOf(SOURCE, refs))).toBe("2 squads");
		expect(
			piecesLabel(piecesOf(SOURCE, [{ id: WAVE?.id ?? "", kind: "wave" }]))
		).toBe("1 wave");
	});
});

describe("text that comes from anywhere", () => {
	test("blocks of a .pop file paste, other keys do not", () => {
		const result = readPieces(`StartingCurrency 9000
			WaveSpawn { Name a TotalCount 3 TFBot { Class Pyro } }
			NotAThing { Class Spy }`);
		const clip = result.ok ? result.clip : null;
		expect(clip?.spawns.map(({ name }) => name)).toEqual(["a"]);
		expect(clip?.waves).toEqual([]);
	});

	test("anything else is turned away", () => {
		for (const text of [
			"",
			"hello",
			"hello world",
			'{"waves":[{"id":"x"}]}',
			"Wave {",
			"Mission { Objective Dance }",
			`${"a { ".repeat(5000)}${"} ".repeat(5000)}`,
			`Wave { ${"a { ".repeat(5000)}${"} ".repeat(5000)} }`,
		]) {
			expect(errorOf(text)).toContain("There is no wave");
		}
	});

	test("a whole mission is for Import", () => {
		expect(errorOf(exportPop(SOURCE))).toContain("Import .pop");
	});
});
