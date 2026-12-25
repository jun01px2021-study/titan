import { describe, expect, test } from "bun:test";
import { sleep } from "bun";

import { MapAddRefused } from "./errors";
import {
	isFileOfMap,
	mapNameIn,
	mapNameOfFile,
	workshopItem,
} from "./workshop";
import { inOrder, mapFileOf } from "./workshop-files";

const ITEM = {
	consumer_app_id: 440,
	file_size: "2048",
	filename: "",
	hcontent_file: "123",
	preview_url: "https://images.example/a.jpg",
	result: 1,
	title: " koth_newmap_b1 ",
};

const steam =
	(item: Record<string, unknown>, status = 200) =>
	() =>
		Promise.resolve(
			Response.json(
				{ response: { publishedfiledetails: [{ ...ITEM, ...item }] } },
				{ status }
			)
		);

describe("workshopItem", () => {
	test("reads the map of an item", async () => {
		expect(await workshopItem("454118349", steam({}))).toEqual({
			id: "454118349",
			manifestId: "123",
			map: "koth_newmap_b1",
			pictureUrl: "https://images.example/a.jpg",
			size: 2048,
			title: "koth_newmap_b1",
		});
	});

	test.each([
		["no public Workshop item", { result: 9 }],
		["not for Team Fortress 2", { consumer_app_id: 730 }],
		["not a map", { filename: "hat.zip" }],
		["not a map", { hcontent_file: "0" }],
	])("refuses: %s", async (text, item) => {
		const answer = workshopItem("454118349", steam(item));
		await expect(answer).rejects.toThrow(text);
		await expect(answer).rejects.toBeInstanceOf(MapAddRefused);
	});

	test("a Steam that is down is not the map's fault", async () => {
		const error = await workshopItem("454118349", steam({}, 503)).catch(
			(problem: unknown) => problem
		);
		expect(String(error)).toContain("503");
		expect(error).not.toBeInstanceOf(MapAddRefused);
	});
});

describe("mapNameIn", () => {
	test("finds the map's name in a title, or nothing", () => {
		expect(mapNameIn("[TF2] CP_Newmap_rc2 (update)")).toBe("cp_newmap_rc2");
		expect(mapNameIn("My nice map")).toBe("");
	});
});

describe("the name of Steam's file", () => {
	test("is the map's name, unless Steam has cut it", () => {
		expect(mapNameOfFile("CTF_Newmap_v1.bsp")).toBe("ctf_newmap_v1");
		expect(mapNameOfFile("maps/ctf_newmap_v1.bsp")).toBe("ctf_newmap_v1");
		expect(mapNameOfFile("ctf_newmap_v")).toBe("");
		expect(mapNameOfFile("new map.bsp")).toBe("");
	});

	test("has to be the name staff add the map with", () => {
		expect(isFileOfMap("CTF_Newmap_v1.bsp", "ctf_newmap_v1")).toBe(true);
		expect(isFileOfMap("ctf_newmap_v1.bsp", "ctf_newmap")).toBe(false);
		expect(isFileOfMap("ctf_newmap_v", "ctf_newmap_v1")).toBe(true);
		expect(isFileOfMap("ctf_newmap_v1.b", "ctf_newmap_v1")).toBe(true);
		expect(isFileOfMap("koth_other_v", "ctf_newmap_v1")).toBe(false);
	});
});

describe("mapFileOf", () => {
	const file = (filename: string, size = 10) => ({
		chunks: [],
		filename,
		size,
	});

	test("takes the map, or the one file whose name Steam has cut", () => {
		expect(mapFileOf([file("a.txt"), file("koth_a.BSP")]).filename).toBe(
			"koth_a.BSP"
		);
		expect(mapFileOf([file("dir", 0), file("koth_a_very_lon")]).filename).toBe(
			"koth_a_very_lon"
		);
	});

	test("refuses no file, two maps and one that is too big", () => {
		expect(() => mapFileOf([])).toThrow("no files");
		expect(() => mapFileOf([file("a.bsp"), file("b.bsp")])).toThrow(
			"more than one file"
		);
		expect(() => mapFileOf([file("a.bsp", 2 ** 31)])).toThrow("too big");
	});
});

describe("inOrder", () => {
	test("hands out in order and keeps to its limit", async () => {
		let running = 0;
		let most = 0;
		const work = async (wait: number) => {
			running += 1;
			most = Math.max(most, running);
			await sleep(wait);
			running -= 1;
			return wait;
		};
		const out: number[] = [];
		for await (const item of inOrder([9, 1, 5, 2], 2, work)) {
			out.push(item);
		}
		expect(out).toEqual([9, 1, 5, 2]);
		expect(most).toBe(2);
	});
});
