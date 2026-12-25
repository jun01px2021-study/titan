import { describe, expect, test } from "bun:test";
import { sleep } from "bun";

import { MapAddRefused } from "./errors";
import { steamName } from "./fakes.testing";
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
	// As Steam really has them: Workshop items 918607198 and 3778832099.
	const BINE = {
		name: "ctf_2bine_v1.bs",
		nameSha1: "2186e9abec36c3a951740dcd126b1134f55ab96b",
	};
	const BADMOON = {
		name: "koth_badmoon_b8",
		nameSha1: "3e45a7571e2674a15c4850c34756c2a28220c0ad",
	};

	test("is found though Steam has cut it, not taken from the title", () => {
		expect(mapNameOfFile(BINE, "ctf_2bine")).toBe("ctf_2bine_v1");
		expect(mapNameOfFile(BADMOON, "koth_badmoon")).toBe("koth_badmoon_b8");
		expect(mapNameOfFile(steamName("pd_gump_rc2"), "")).toBe("pd_gump_rc2");
	});

	test("gets a few cut characters back, or all from the title", () => {
		const long = steamName("koth_harvest_winter_b2");
		expect(mapNameOfFile(steamName("cp_dustbowl_winter"), "")).toBe(
			"cp_dustbowl_winter"
		);
		expect(mapNameOfFile(long, "koth_harvest_winter_b2")).toBe(
			"koth_harvest_winter_b2"
		);
		expect(mapNameOfFile(long, "koth_harvest_winter")).toBe("");
	});

	test("is no map name when a server could not load it", () => {
		expect(mapNameOfFile(steamName("new map"), "")).toBe("");
	});

	test("has to be the name staff add the map with", () => {
		expect(isFileOfMap(BINE, "ctf_2bine_v1")).toBe(true);
		expect(isFileOfMap(BINE, "ctf_2bine")).toBe(false);
		expect(isFileOfMap(BADMOON, "koth_badmoon_b8a")).toBe(false);
	});
});

describe("mapFileOf", () => {
	const file = (filename: string, size = 10) => ({
		chunks: [],
		filename,
		sha_filename: "",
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
