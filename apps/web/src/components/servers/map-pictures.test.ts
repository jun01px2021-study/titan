import { describe, expect, test } from "bun:test";

import {
	mapBackdrop,
	mapBaseName,
	mapCover,
	mapFileName,
} from "@/components/servers/map-pictures";

describe("mapBaseName", () => {
	test("drops the folder, the mode prefix and the suffixes", () => {
		expect(mapBaseName("ctf_2fort")).toBe("2fort");
		expect(mapBaseName("ctf_2fort_invasion")).toBe("2fort");
		expect(mapBaseName("koth_harvest_final")).toBe("harvest");
		expect(mapBaseName("workshop/pl_upward.ugc123")).toBe("upward");
		expect(mapBaseName("CP_Gravelpit")).toBe("gravelpit");
		expect(mapBaseName("2fort")).toBe("2fort");
		expect(mapBaseName("")).toBe("");
	});

	test("mapFileName drops only the folder and the workshop id", () => {
		expect(mapFileName("workshop/PL_Badwater.ugc123")).toBe("pl_badwater");
	});
});

describe("mapBackdrop", () => {
	const none = new Map<string, string>();

	test("the map's picture from the database wins", () => {
		const covers = new Map([["ctf_2fort", "https://cdn.example/2fort.jpg"]]);
		expect(mapBackdrop("ctf_2fort", covers)).toEqual({
			kind: "picture",
			src: "https://cdn.example/2fort.jpg",
		});
	});

	test("the picture the server list came with needs no other read", () => {
		const sent = "https://cdn.example/sent.jpg";
		const picture = { kind: "picture", src: sent } as const;
		expect(mapBackdrop("cp_orange_zn1_winter4", none, sent)).toEqual(picture);
		// The same picture once the covers are in: it does not change again.
		const covers = new Map([["pl_upward", "https://cdn.example/up.jpg"]]);
		expect(mapBackdrop("pl_upward", covers, sent)).toEqual(picture);
		expect(mapBackdrop(null, covers, sent)).toBeNull();
	});

	test("found by a workshop or mixed-case name", () => {
		const covers = new Map([["pl_upward", "https://cdn.example/up.jpg"]]);
		expect(mapCover(covers, "workshop/PL_Upward.ugc123")).toBe(
			"https://cdn.example/up.jpg"
		);
		expect(mapCover(covers, "cp_none")).toBeNull();
		expect(mapCover(covers, null)).toBeNull();
	});

	test("a map with a main menu picture gets it at every width", () => {
		const got = mapBackdrop("pl_upward", none);
		expect(got?.kind).toBe("menu");
		expect(got?.kind === "menu" ? got.backdrop.key : "").toBe("upward");
	});

	test("neither: null, so the hero's own picture stands in", () => {
		expect(mapBackdrop("cp_orange_zn1_winter4", none)).toBeNull();
		expect(mapBackdrop(null, none)).toBeNull();
	});
});
