// Every grant reason that hands out an item says what the player did (#1963):
// a new one without a kind would be told as "A reward".
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { classifyGameReason } from "./item-cause";

const GAME = join(import.meta.dir, "..");
const GIVES_ITEMS = /kind: "(?:item|chest)"/;
const REASON = /reason: ["`]([^"`$]+)/g;
/** Reasons of the XP beside an item, and of money taken (`game:…`). */
const NO_ITEM = /^(?:teamContract$|game:)/;

/** The reasons written in the files that hand out items or chests. */
const reasonsInCode = (): string[] =>
	readdirSync(GAME, { recursive: true })
		.map(String)
		.filter(
			(path) =>
				path.endsWith(".ts") &&
				!path.endsWith(".test.ts") &&
				!path.startsWith("testing")
		)
		.map((path) => readFileSync(join(GAME, path), "utf8"))
		.filter((code) => GIVES_ITEMS.test(code))
		.flatMap((code) => [...code.matchAll(REASON)].map((m) => m[1] ?? ""))
		.filter((reason) => !NO_ITEM.test(reason));

describe("classifyGameReason", () => {
	test("knows every reason in the code that hands out items", () => {
		const reasons = reasonsInCode();
		expect(reasons).toContain("levelUp");
		expect(reasons).toContain("teamcontracts.complete");
		expect(
			reasons.filter((r) => classifyGameReason(r).activity === "game")
		).toEqual([]);
	});

	test.each([
		["loot:chest", "loot"],
		["loot:pinata", "loot"],
		["Item_StackOfChests", "stack-of-chests"],
		["Item_BasketOfEggs", "basket-of-eggs"],
		["Item_Giftapult", "giftapult"],
		["Item_GiftWrap", "gift_wrap"],
		["Chest_SupplyDrop_Fragment", "fragment"],
		["contracts.turnIn", "contract"],
		["challenges.completed", "challenge"],
		["challenges.setCompleted", "challenge"],
		["weekly-10h", "weekly-playtime"],
		["chest", "reward-chest"],
		["event:armageddon", "armageddon"],
		["petPresent", "pet-present"],
		["legends.loot", "legend"],
	] as const)("%s is told as %s", (reason, kind) => {
		expect(classifyGameReason(reason).activity).toBe(kind);
	});

	test("a reason nobody mapped is a reward and nothing more", () => {
		expect(classifyGameReason("something.new")).toEqual({
			activity: "game",
			origin: "reward",
		});
	});
});
