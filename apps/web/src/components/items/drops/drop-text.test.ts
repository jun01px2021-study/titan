/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { DROPS_PAGE_SIZE, type DropRow } from "@hype/contracts/item-history";

import { partsToText } from "../history/event-text";
import {
	dropParts,
	dropStory,
	dropsApiQuery,
	dropsHref,
	HOW_CHIPS,
	mergeById,
	newerThan,
	parseDropFilters,
} from "./drop-text";

const item = { id: "i", image: "", name: "Hat", quality: "Rare", type: "Hat" };

const row = (facts: Partial<DropRow>): DropRow => ({
	activity: null,
	at: "2026-12-01T00:00:00.000Z",
	gift: null,
	how: "drop",
	id: "a",
	item,
	player: {
		avatar: "",
		name: "Dana",
		nameColor: "",
		private: false,
		steamId: "76561198000000001",
	},
	quantity: 1,
	serial: 1,
	server: null,
	source: null,
	...facts,
});

const text = (facts: Partial<DropRow>) => partsToText(dropParts(row(facts)));

describe("drops feed wording", () => {
	test("says how it was received, out of what and where", () => {
		expect(
			text({ how: "unbox", source: { ...item, name: "Supply Chest" } })
		).toBe("unboxed from Supply Chest");
		expect(
			text({
				how: "drop",
				server: { id: "s", map: "tfdb_octagon", name: "Dodgeball 1" },
			})
		).toBe("dropped on Dodgeball 1 (tfdb_octagon)");
		expect(
			text({ how: "drop", server: { id: "s", map: "", name: "Dodgeball 1" } })
		).toBe("dropped on Dodgeball 1");
		expect(text({ activity: "card-set", how: "craft" })).toBe(
			"crafted from a card set"
		);
		expect(text({ activity: "art", how: "craft" })).toBe(
			"finished an artwork from nine art pieces"
		);
		expect(text({ activity: "contract", how: "reward" })).toBe(
			"finished a contract"
		);
		expect(
			text({
				activity: "contract",
				earned: { kind: "contract", name: "Rocket Man" },
				how: "reward",
			})
		).toBe("finished the contract Rocket Man");
		expect(
			text({ earned: { kind: "level-up", numbers: [42] }, how: "reward" })
		).toBe("reached level 42");
		expect(
			text({
				activity: "loot",
				how: "drop",
				server: { id: "s", map: "", name: "Dodgeball 1" },
			})
		).toBe("found while playing on Dodgeball 1");
		expect(
			text({
				activity: "fragment",
				how: "reward",
				source: { ...item, name: "Supply Fragment" },
			})
		).toBe("reward from Supply Fragment");
		expect(text({ activity: "something-new", how: "reward" })).toBe("reward");
	});
});

describe("gifts in the drops feed (#1061)", () => {
	const giver = {
		avatar: "",
		name: "Alex",
		nameColor: "",
		steamId: "76561198000000002",
	};
	const story = (gift: DropRow["gift"]) =>
		partsToText(dropStory(row({ gift, how: "gift" })));
	const at = "2026-12-01T00:00:00.000Z";

	test("a gift names the giver, the item and the recipient", () => {
		expect(story({ at, giver, kind: "gift", via: "shop" })).toBe(
			"Alex gifted Hat to Dana"
		);
		expect(story({ at, giver, kind: "gift", via: "secret-santa" })).toBe(
			"Alex gifted Hat to Dana for Secret Santa"
		);
		expect(story({ at, giver, kind: "gift", via: "birthday" })).toBe(
			"Alex gifted Hat to Dana for their birthday"
		);
	});

	test("a giver the API does not name is left out", () => {
		expect(story({ at, giver: null, kind: "gift", via: "shop" })).toBe(
			"Dana received Hat as a gift"
		);
		expect(story({ at, giver: null, kind: "giveaway", via: "giveaway" })).toBe(
			"Dana won Hat in a giveaway"
		);
	});

	test("a giveaway prize and a staff grant have their own wording", () => {
		expect(story({ at, giver, kind: "giveaway", via: "giveaway" })).toBe(
			"Dana won Hat in a giveaway by Alex"
		);
		expect(story({ at, giver: null, kind: "staff-grant", via: "staff" })).toBe(
			"Dana received Hat as a staff grant"
		);
	});

	test("other rows lead with the player", () => {
		const unbox = row({ how: "unbox", source: { ...item, name: "Chest" } });
		expect(partsToText(dropStory(unbox))).toBe("Dana unboxed from Chest");
	});

	test("Gifts is a filter of its own, kept in the URL", () => {
		expect(HOW_CHIPS.map((chip) => chip.value)).toContain("gift");
		expect(parseDropFilters({ how: "gift" })).toEqual({
			how: "gift",
			quality: null,
		});
		expect(dropsHref({ how: "gift", quality: null })).toBe("/drops?how=gift");
	});
});

describe("drops feed filters", () => {
	test("the URL carries the filters; bad values fall back to the default view", () => {
		expect(parseDropFilters({})).toEqual({ how: null, quality: null });
		expect(parseDropFilters({ how: "unbox", quality: "rare" })).toEqual({
			how: "unbox",
			quality: "Rare",
		});
		expect(parseDropFilters({ how: ["craft", "drop"] }).how).toBe("craft");
		expect(parseDropFilters({ how: "trade", quality: "Shiny" })).toEqual({
			how: null,
			quality: null,
		});
	});

	test("the default view is plain /drops", () => {
		expect(dropsHref({ how: null, quality: null })).toBe("/drops");
		expect(dropsHref({ how: "unbox", quality: "Epic" })).toBe(
			"/drops?how=unbox&quality=Epic"
		);
	});

	test("the API query leaves out absent filters and asks for one page", () => {
		expect(dropsApiQuery({ how: null, quality: null })).toEqual({
			limit: DROPS_PAGE_SIZE,
		});
		expect(dropsApiQuery({ how: "drop", quality: "Rare" })).toEqual({
			how: "drop",
			limit: DROPS_PAGE_SIZE,
			quality: "Rare",
		});
	});
});

describe("merging new rows", () => {
	const ids = (list: { id: string }[]) => list.map((r) => r.id);
	const rows = (...list: string[]) => list.map((id) => ({ id }));

	test("only rows newer than the newest one shown are new", () => {
		expect(ids(newerThan(rows("c", "b", "a"), "b"))).toEqual(["c"]);
		expect(ids(newerThan(rows("c", "b", "a"), "c"))).toEqual([]);
		expect(ids(newerThan(rows("b", "a"), null))).toEqual(["b", "a"]);
	});

	test("each row shows once, new rows first", () => {
		expect(ids(mergeById(rows("d", "c"), rows("c", "b", "a")))).toEqual([
			"d",
			"c",
			"b",
			"a",
		]);
	});
});
