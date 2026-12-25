// Which files a sponsor can upload (titantf/titan#672), by name and size.
import { describe, expect, test } from "bun:test";

import {
	isOpenSponsoredMap,
	planSponsoredMap,
	SPONSORED_MAP_MAX_MB,
	SPONSORED_MAP_OPEN_DAYS,
} from "./sponsored-map-uploads";
import { MAP_PARTS_KEPT_DAYS } from "./staff-map-adds";

const MB = 1024 * 1024;
const file = (name: string, size = 100) => ({ name, size });

describe("planSponsoredMap", () => {
	test("takes a .bsp alone or with its .nav, in lower case", () => {
		expect(planSponsoredMap([file("Koth_Mine_B1.bsp")])).toEqual({
			files: [{ kind: "bsp", name: "koth_mine_b1.bsp", size: 100 }],
			map: "koth_mine_b1",
			problem: null,
		});
		expect(
			planSponsoredMap([file("koth_mine.bsp"), file("koth_mine.nav")]).problem
		).toBeNull();
	});

	test("refuses paths, other files, archives and missions", () => {
		const bad = [
			[file("../koth_mine.bsp")],
			[file("maps/koth_mine.bsp")],
			[file("C:\\koth_mine.bsp")],
			[file("koth mine.bsp")],
			[file("koth_mine.bsp.exe")],
			[file("koth_mine.bsp.bz2")],
			[file("koth_mine.zip")],
			[file("koth_mine.nav")],
			[file("koth_mine.bsp"), file("koth_other.nav")],
			[file("mvm_mine.bsp"), file("mvm_mine_adv_test.pop")],
			[],
		];
		for (const files of bad) {
			expect(planSponsoredMap(files)).toMatchObject({
				files: [],
				problem: expect.any(String),
			});
		}
	});

	test("refuses a file over its limit, and an empty one", () => {
		const { bsp, nav } = SPONSORED_MAP_MAX_MB;
		const map = (size: number) => file("koth_mine.bsp", size);
		expect(planSponsoredMap([map(bsp * MB)]).problem).toBeNull();
		expect(planSponsoredMap([map(bsp * MB + 1)]).problem).toContain("512 MB");
		expect(planSponsoredMap([map(0)]).problem).toContain("empty");
		expect(
			planSponsoredMap([map(100), file("koth_mine.nav", nav * MB + 1)]).problem
		).toContain("32 MB");
	});
});

test("an upload closes before its parts are deleted", () => {
	expect(SPONSORED_MAP_OPEN_DAYS).toBeLessThan(MAP_PARTS_KEPT_DAYS);
});

test("only undecided uploads are open", () => {
	expect(isOpenSponsoredMap("waiting")).toBe(true);
	expect(isOpenSponsoredMap("refused")).toBe(false);
	expect(isOpenSponsoredMap("expired")).toBe(false);
});
