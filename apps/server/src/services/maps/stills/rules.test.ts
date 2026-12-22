import { describe, expect, test } from "bun:test";

import { STILL_PICKS } from "./picks";
import {
	bestShot,
	coverAfterScrape,
	mapRef,
	mapStem,
	parsePick,
	readInfobox,
	rotationMaps,
	umcMaps,
	wikiPictureIndex,
} from "./rules";

describe("parsePick", () => {
	test("reads every kind of pick", () => {
		expect(parsePick("m", undefined)).toEqual({ kind: "auto" });
		expect(parsePick("m", 3)).toEqual({ kind: "shot", shot: 3 });
		expect(parsePick("m", "skip")).toEqual({ kind: "skip" });
		expect(parsePick("m", "capture")).toEqual({ kind: "capture" });
		expect(parsePick("m", "workshop:123")).toEqual({
			id: "123",
			kind: "workshop",
			shot: null,
		});
		expect(parsePick("m", "workshop:123#2")).toEqual({
			id: "123",
			kind: "workshop",
			shot: 2,
		});
		expect(parsePick("m", "wiki:Badlands2.png")).toEqual({
			file: "Badlands2.png",
			kind: "wiki",
		});
	});

	test("refuses a bad pick", () => {
		expect(() => parsePick("m", 0)).toThrow();
		expect(() => parsePick("m", "wiki:notes.txt")).toThrow();
		expect(() => parsePick("m", "render")).toThrow();
	});

	test("every committed pick reads", () => {
		for (const [name, value] of Object.entries(STILL_PICKS)) {
			expect(parsePick(name, value).kind).not.toBe("auto");
		}
	});
});

describe("map names", () => {
	test("reads plain and Workshop names", () => {
		expect(mapRef(" CP_Badlands ")).toEqual({
			name: "cp_badlands",
			workshopId: null,
		});
		expect(mapRef("workshop/pl_polar.ugc2628069759")).toEqual({
			name: "pl_polar",
			workshopId: "2628069759",
		});
		expect(mapRef("workshop_2628069759")).toEqual({
			name: "workshop_2628069759",
			workshopId: "2628069759",
		});
		expect(mapRef("workshop/2628069759")).toBeNull();
		expect(mapRef("../etc")).toBeNull();
	});

	test("reads a rotation file", () => {
		const text = "// comment\nmvm_decoy\n\n  mvm_bigrock // stock\n";
		expect(rotationMaps(text).map((r) => r.name)).toEqual([
			"mvm_decoy",
			"mvm_bigrock",
		]);
	});

	test("reads a UMC cycle, Workshop ids of commented entries too", () => {
		const text = [
			'"umc_mapcycle"',
			"{",
			'    "Recently Added"',
			"    {",
			'        "workshop_3239201271" { "display" "gg_badworks_v18 (Gun Game)" }',
			'        "cp_dustbowl" {}',
			'    //     "workshop_2628069759" { "display" "pl_polar" }',
			"    }",
			"}",
		].join("\n");
		const umc = umcMaps(text);
		expect(umc.live.map((r) => r.name)).toEqual([
			"gg_badworks_v18",
			"cp_dustbowl",
		]);
		expect(umc.workshop.get("pl_polar")).toBe("2628069759");
		expect(umc.workshop.get("gg_badworks_v18")).toBe("3239201271");
	});

	test("strips version tokens", () => {
		expect(mapStem("koth_teien_rc6")).toBe("koth_teien");
		expect(mapStem("koth_lakeside_final")).toBe("koth_lakeside");
		expect(mapStem("cp_badlands")).toBe("cp_badlands");
		expect(mapStem("cp_degrootkeep_xmas")).toBe("cp_degrootkeep_xmas");
	});
});

describe("TF2 Wiki", () => {
	const infobox =
		"{{Map infobox\n  | map-status = official\n  | map-file-name = cp_badlands\n  | map-image = Badlands2.png\n}}";

	test("reads the infobox", () => {
		expect(readInfobox(infobox)).toEqual({
			image: "Badlands2.png",
			names: ["cp_badlands"],
		});
		expect(
			readInfobox(infobox.replace("Badlands2.png", "Poster Coal Town.png"))
				.image
		).toBeNull();
		expect(readInfobox("no infobox")).toEqual({ image: null, names: [] });
	});

	test("finds a picture by name, then by a stem only one page has", () => {
		const find = wikiPictureIndex([
			{ image: "Badlands2.png", names: ["cp_badlands"] },
			{ image: "Lakeside.png", names: ["koth_lakeside_final"] },
			{ image: "A.png", names: ["pl_twin_b1"] },
			{ image: "B.png", names: ["pl_twin_b2"] },
		]);
		expect(find("cp_badlands")).toBe("Badlands2.png");
		expect(find("koth_lakeside_rc2")).toBe("Lakeside.png");
		expect(find("pl_twin_b1")).toBe("A.png");
		expect(find("pl_twin_b3")).toBeNull();
		expect(find("ctf_nothing")).toBeNull();
	});
});

describe("choices", () => {
	test("takes the widest screen-shaped screenshot", () => {
		expect(
			bestShot([
				{ height: 1080, shot: 1, width: 1920 },
				{ height: 1440, shot: 2, width: 2560 },
				{ height: 2000, shot: 3, width: 3000 },
			])?.shot
		).toBe(2);
		expect(bestShot([{ height: 720, shot: 1, width: 1024 }])).toBeNull();
	});

	test("a staff cover or upload wins over a scraped shot", () => {
		const shots = [
			{ id: "s", kind: "scraped", status: "approved" },
			{ id: "u", kind: "upload", status: "approved" },
			{ id: "p", kind: "spectator", status: "approved" },
		];
		expect(coverAfterScrape("p", shots, "s")).toBeNull();
		expect(coverAfterScrape(null, shots, "s")).toBe("u");
		expect(coverAfterScrape("u", shots, "s")).toBeNull();
		const scraped = [{ id: "s", kind: "scraped", status: "approved" }];
		expect(coverAfterScrape(null, scraped, "s")).toBe("s");
		expect(coverAfterScrape("s", scraped, "s")).toBeNull();
		expect(coverAfterScrape("old", [], "s")).toBe("s");
	});
});
