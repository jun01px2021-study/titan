import { describe, expect, test } from "bun:test";

import {
	checkTf2Data,
	TF2_DATA_MAX_LEFT_OUT,
	type Tf2DataCheck,
	type Tf2DataCheckInput,
} from "./data-check";
import { TF2_DATA_FILES } from "./data-files";
import {
	CLASS_ITEMS,
	type FixtureFiles,
	listOf,
	REAL_COUNTS,
	removeFrom,
	tf2DataFixture,
} from "./testing/data-fixture";

const PICTURES = "https://media.example.test/tf2/";

const check = (
	files: FixtureFiles,
	previous: Tf2DataCheckInput["previous"] = null,
	pictureBase: string | null = PICTURES
): Tf2DataCheck => checkTf2Data({ files, pictureBase, previous });

function passed(result: Tf2DataCheck) {
	if (!result.ok) {
		throw new Error(`refused: ${result.refused.join("; ")}`);
	}
	return result;
}

function refused(result: Tf2DataCheck): string {
	if (result.ok) {
		throw new Error("the data was accepted");
	}
	return result.refused.join("\n");
}

const leftOut = (result: Tf2DataCheck): string[] => passed(result).leftOut;

/** The check of a fixture after `change`, held against an unchanged one. */
const changed = (
	change: (files: FixtureFiles) => void,
	previous: Tf2DataCheckInput["previous"] = null
): Tf2DataCheck => {
	const files = tf2DataFixture();
	change(files);
	return check(files, previous);
};
const lastGood = () => ({ files: tf2DataFixture(), kept: {} });

describe("the first data", () => {
	test("the real counts of the game pass", () => {
		const { counts, kept } = passed(check(tf2DataFixture()));
		expect(Object.keys(counts).sort()).toEqual([...TF2_DATA_FILES].sort());
		expect(counts["skins.json"]).toBe(REAL_COUNTS.skins);
		expect(counts["taunts.json"]).toBe(REAL_COUNTS.taunts);
		expect(counts["unusuals.json"]).toBe(
			REAL_COUNTS.hatEffects +
				REAL_COUNTS.tauntEffects +
				REAL_COUNTS.weaponEffects
		);
		expect(kept).toEqual({});
	});

	test("three weapon effects are refused, with or without older data", () => {
		const cut = (files: FixtureFiles) => {
			removeFrom(listOf(files, "unusuals.json", "weapon"), 1);
		};
		const reason = "unusuals.json weapon: 3 entries, at least 4 expected";
		expect(refused(changed(cut))).toBe(reason);
		expect(refused(changed(cut, lastGood()))).toBe(reason);
	});

	test.each([
		["unusuals.json", "hat", 299],
		["unusuals.json", "taunt", 179],
		["skins.json", "skins", 99],
		["taunts.json", "items", 99],
	])("%s %s with %i entries is too small", (file, key, left) => {
		const result = changed((files) => {
			const list = listOf(files, file, key);
			removeFrom(list, Object.keys(list).length - left);
		});
		expect(refused(result)).toContain(`${left} entries, at least ${left + 1}`);
	});
});

describe("broken files", () => {
	test("a missing or an unknown file refuses everything", () => {
		expect(
			refused(
				changed((files) => {
					Reflect.deleteProperty(files, "taunts.json");
					files["secrets.json"] = {};
				})
			)
		).toBe("taunts.json is missing\n1 files are not part of the item data");
	});

	const styled = (model: string) =>
		changed((files) => {
			Object.assign(listOf(files, "items-scout.json", "items")["7"] as object, {
				st: { "1": { m: model } },
			});
		});

	test("a style without a 3D model yet has an empty one", () => {
		passed(styled(""));
		passed(styled("player/items/all_class/hat_s1"));
	});

	test.each(["../hat", "/hat", " ", "https://elsewhere.example/hat"])(
		"an item with the style model '%s' is left out",
		(model) => {
			expect(leftOut(styled(model))).toEqual([
				'7 "Item 7": st.1.m: Not a path of the assets (items-scout.json)',
			]);
		}
	);

	test.each([
		"https://elsewhere.example/tf2/a.webp",
		"https://media.example.test/uploads/a.webp",
		"https://media.example.test/tf2/../uploads/a.webp",
		"https://media.example.test/tf2/a.svg",
		"../../secret.png",
		"/etc/passwd",
		"javascript:alert(1)",
	])("a taunt with the picture %s is left out", (picture) => {
		const result = changed((files) => {
			Object.assign(listOf(files, "taunts.json", "items")["30000"] as object, {
				picture,
			});
		});
		expect(leftOut(result)).toEqual([
			'30000 "Taunt 30000": picture: Not a picture of ours (taunts.json)',
		]);
	});

	test("a picture on our bucket passes, but not without a bucket", () => {
		const files = tf2DataFixture();
		Object.assign(listOf(files, "taunts.json", "items")["30000"] as object, {
			picture: `${PICTURES}taunts/30000.webp`,
		});
		passed(check(files));
		expect(leftOut(check(files, null, null))[0]).toContain("picture");
	});

	test("an item cannot be equipment and a trade good", () => {
		const result = changed((files) => {
			const goods = listOf(files, "trade-goods.json", "items");
			goods["5"] = goods["50000"];
		});
		expect(refused(result)).toBe("Both equipment and a trade good: 5");
	});
});

describe("a few broken entries (#1710)", () => {
	const breakItems = (files: FixtureFiles, file: string, count: number) => {
		const items = listOf(files, file, "items");
		for (const id of Object.keys(items).slice(0, count)) {
			Object.assign(items[id] as object, { m: "../hat" });
		}
	};
	const servedScout = (result: Tf2DataCheck) =>
		listOf(passed(result).files as FixtureFiles, "items-scout.json", "items");

	test("the item is left out and named once for all its classes", () => {
		const result = changed((files) => {
			for (const tf2Class of ["scout", "soldier", "pyro", "demoman"]) {
				breakItems(files, `items-${tf2Class}.json`, 1);
			}
		});
		expect(leftOut(result)).toEqual([
			'1 "Item 1": m: Not a path of the assets (items-scout.json, items-soldier.json, items-pyro.json and 1 more)',
		]);
		expect(servedScout(result)["1"]).toBeUndefined();
		expect(servedScout(result)["2"]).toBeDefined();
	});

	test("an item that was good before keeps its last entry", () => {
		const result = changed(
			(files) => breakItems(files, "items-scout.json", 1),
			lastGood()
		);
		expect(leftOut(result)).toHaveLength(1);
		expect(servedScout(result)["1"]).toEqual(
			listOf(tf2DataFixture(), "items-scout.json", "items")["1"]
		);
	});

	test("many broken entries refuse everything", () => {
		const broken = (count: number) =>
			changed((files) => breakItems(files, "items-scout.json", count));
		expect(leftOut(broken(TF2_DATA_MAX_LEFT_OUT))).toHaveLength(
			TF2_DATA_MAX_LEFT_OUT
		);
		expect(refused(broken(TF2_DATA_MAX_LEFT_OUT + 1))).toContain(
			"items-scout.json: items.1.m: Not a path of the assets"
		);
	});

	test("a list that is too small without them says which they are", () => {
		const result = changed((files) => {
			listOf(files, "unusuals.json", "weapon")["701"] = "";
		});
		expect(refused(result)).toContain("3 entries, at least 4 expected\n701: ");
	});
});

describe("against the last good data", () => {
	const scout = (files: FixtureFiles) =>
		listOf(files, "items-scout.json", "items");

	test("a list that lost more than 3 % is refused", () => {
		const result = changed((files) => {
			removeFrom(scout(files), 34);
		}, lastGood());
		expect(refused(result)).toContain(
			`items-scout.json: 1066 entries, the last good data has ${CLASS_ITEMS}`
		);
	});

	test("too many known ids gone is refused, even with new ones for them", () => {
		const result = changed((files) => {
			const items = scout(files);
			const [first] = Object.values(items);
			for (const id of removeFrom(items, 34)) {
				items[String(Number(id) + 10_000)] = first;
			}
		}, lastGood());
		expect(refused(result)).toContain("34 of 1100 known ids are gone");
	});

	test("a few removed ids keep their last entry, publish after publish", () => {
		const second = passed(
			changed((files) => {
				removeFrom(scout(files), 33);
			}, lastGood())
		);
		expect(second.kept["items-scout.json"]).toHaveLength(33);
		expect(second.counts["items-scout.json"]).toBe(CLASS_ITEMS);

		// The same 33 are still gone and 30 more are: only the 30 are new losses.
		const third = passed(
			changed((files) => {
				removeFrom(scout(files), 63);
			}, second)
		);
		expect(third.kept["items-scout.json"]).toHaveLength(63);
		const served = third.files["items-scout.json"] as {
			items: Record<string, { n: string } | undefined>;
		};
		expect(served.items["1"]?.n).toBe("Item 1");
		expect(served.items["63"]?.n).toBe("Item 63");
	});

	test("an id that comes back is served as it is now", () => {
		const second = passed(
			changed((files) => {
				removeFrom(scout(files), 1);
			}, lastGood())
		);
		const third = passed(
			changed((files) => {
				Object.assign(scout(files)["1"] as object, { n: "Renamed" });
			}, second)
		);
		expect(third.kept).toEqual({});
		const served = third.files["items-scout.json"] as {
			items: Record<string, { n: string } | undefined>;
		};
		expect(served.items["1"]?.n).toBe("Renamed");
	});
});
