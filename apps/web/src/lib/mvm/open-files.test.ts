// Chosen .pop files as a mission (#919).
import { afterEach, describe, expect, test } from "bun:test";

import {
	decodePop,
	hasNews,
	openPop,
	type PopFiles,
	readPopFiles,
} from "./open-files";

const MISSION = `#base robot_giant.pop
#base robot_mine.pop
WaveSchedule { Wave { WaveSpawn { TFBot { Template T_Mine } } } }`;
const MINE = "WaveSchedule { Templates { T_Mine { Health 5 } } }";

const NO_FILES: PopFiles = new Map();
const file = (name: string, text: string) => new File([text], name);
const realFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = realFetch;
});

/** Answers for TF2's own robot files, with nothing in them. */
function serveShipped() {
	globalThis.fetch = (() =>
		Promise.resolve(
			Response.json({ pop: "WaveSchedule { }" })
		)) as unknown as typeof fetch;
}

describe("opening .pop files", () => {
	test("a mission with its template file, in any order", async () => {
		serveShipped();
		const files = await readPopFiles([
			file("Robot_Mine.pop", MINE),
			file("mvm_decoy_Trouble.pop", MISSION),
		]);
		const opened = await openPop({
			files,
			map: "mvm_rottenburg",
			pasted: null,
		});
		expect(opened.mission.map).toBe("mvm_decoy");
		expect(opened.mission.name).toBe("Trouble");
		expect(opened.mission.bases).toEqual(["robot_giant.pop"]);
		expect(opened.mission.templates.map(({ key }) => key)).toEqual(["T_Mine"]);
		expect(opened.missing).toEqual([]);
	});

	test("a pasted mission asks for the file it names", async () => {
		const opened = await openPop({
			files: NO_FILES,
			map: "mvm_decoy",
			pasted: MISSION,
		});
		expect(opened.missing).toEqual(["robot_mine.pop"]);
		expect(hasNews(opened)).toBe(true);
	});

	test("two missions at once are refused", async () => {
		const files = await readPopFiles([
			file("mvm_a_one.pop", MISSION),
			file("mvm_a_two.pop", MISSION),
		]);
		await expect(
			openPop({ files, map: "mvm_decoy", pasted: null })
		).rejects.toThrow("Choose one mission");
	});

	test("Windows' own letters are read, not lost", () => {
		expect(decodePop(new Uint8Array([0x47, 0x72, 0xf6]))).toBe("Grö");
		expect(decodePop(new TextEncoder().encode("Grö"))).toBe("Grö");
	});
});
