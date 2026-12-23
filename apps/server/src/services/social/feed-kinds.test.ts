// The feed's filter (#1707): every kind of post has a switch, and a choice
// comes back the same from an address and from the account.
import { describe, expect, test } from "bun:test";
import {
	cleanFeedChoice,
	FEED_GROUPS,
	FEED_RARITIES,
	type FeedChoice,
	FILTER_KINDS,
	feedChoiceCount,
	feedChoiceKey,
	feedChoiceLines,
	feedChoiceOfKey,
	feedChoiceQuery,
	NO_FILTER,
	parseFeedChoice,
	rarityLabel,
	switchKinds,
} from "@hype/contracts/feed-kinds";
import { ITEM_QUALITIES } from "@hype/contracts/items";
import { POST_KINDS } from "@hype/db";

import { kindClauses } from "./feed-filter";

/** The row under a page's comments: no feed shows it. */
const NO_SWITCH: readonly string[] = ["page"];

const kindsOf = (id: string) =>
	FEED_GROUPS.filter((group) => group.id === id).flatMap(({ kinds }) =>
		kinds.map(({ kind }) => kind)
	);

describe("the groups", () => {
	test("every kind of post is in exactly one: add a new kind to FEED_GROUPS", () => {
		const known = POST_KINDS.filter((kind) => !NO_SWITCH.includes(kind));
		expect<string[]>([...FILTER_KINDS].sort()).toEqual([...known].sort());
		expect(new Set(FILTER_KINDS).size).toBe(FILTER_KINDS.length);
	});

	test("no group is called like a kind", () => {
		const kinds = new Set<string>(POST_KINDS);
		expect(FEED_GROUPS.filter(({ id }) => kinds.has(id))).toEqual([]);
	});

	test("the rarities are those of the items, above Common", () => {
		expect(FEED_RARITIES.map(rarityLabel)).toEqual(
			ITEM_QUALITIES.filter((quality) => quality !== "Common")
		);
	});
});

describe("a choice", () => {
	const casinoOff = switchKinds(NO_FILTER, kindsOf("casino"), false);
	const CASES: [string, FeedChoice, string][] = [
		["nothing", NO_FILTER, ""],
		["a group off", casinoOff, "hide=casino"],
		[
			"a kind off",
			switchKinds(NO_FILTER, ["safe_status"], false),
			"hide=safe_status",
		],
		["one kind on", parseFeedChoice({ show: "news" }), "show=news"],
		["everything off", cleanFeedChoice({ off: FILTER_KINDS }), ""],
		[
			"all three",
			{ ...casinoOff, from: "guild", rarity: "epic" },
			"from=guild&hide=casino&rarity=epic",
		],
	];
	for (const [name, choice, key] of CASES) {
		test(`${name} comes back from an address`, () => {
			if (key || choice === NO_FILTER) {
				expect(feedChoiceKey(choice)).toBe(key);
			}
			expect(feedChoiceOfKey(feedChoiceKey(choice))).toEqual(choice);
		});
	}

	test("what an address gets wrong filters nothing", () => {
		expect(
			parseFeedChoice({
				from: "me",
				hide: "nonsense,,page",
				rarity: "Common",
				show: "later_kind",
			})
		).toEqual(NO_FILTER);
		expect(feedChoiceQuery(NO_FILTER)).toEqual({});
	});

	test("the switch of a group turns its kinds off and on", () => {
		expect([...casinoOff.off].sort()).toEqual(kindsOf("casino").sort());
		expect(switchKinds(casinoOff, kindsOf("casino"), true)).toEqual(NO_FILTER);
	});

	test("says what is filtered, a whole group in one line", () => {
		const some = switchKinds(casinoOff, ["marriage"], false);
		expect(
			feedChoiceLines({ ...some, from: "following", rarity: "epic" })
		).toEqual(["Following", "No Casino", "No Weddings", "Epic or better"]);
		expect(feedChoiceLines(parseFeedChoice({ show: "news" }))).toEqual([
			"Only News",
		]);
		expect(feedChoiceCount(NO_FILTER)).toBe(0);
		// No drops are shown: their rarity changes nothing.
		const noItems = switchKinds(NO_FILTER, kindsOf("items"), false);
		expect(feedChoiceLines({ ...noItems, rarity: "epic" })).toEqual([
			"No Drops and Items",
		]);
	});
});

describe("the query of a choice", () => {
	test("names the shorter list of kinds", () => {
		expect(kindClauses(NO_FILTER)).toEqual([]);
		expect(kindClauses(parseFeedChoice({ hide: "together" }))).toEqual([
			{ kind: { $nin: ["marriage", "anniversary", "birthday", "lfg"] } },
		]);
		expect(kindClauses(parseFeedChoice({ show: "together" }))).toEqual([
			{ kind: { $in: ["marriage", "anniversary", "birthday", "lfg"] } },
		]);
	});
});
