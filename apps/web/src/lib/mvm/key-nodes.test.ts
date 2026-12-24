import { describe, expect, test } from "bun:test";
import { ANY_BLOCK, ANY_NAME } from "@hype/contracts/mvm/catalog/keys";

import { controlOf, meantKey, pickableKeys } from "./key-nodes";

const typeOf = (block: string, key: string, value: string) =>
	controlOf(block, { key, value })?.type;

describe("the control of a key", () => {
	test("one word in place of a block has a control for that word", () => {
		expect(typeOf("bot", "SpawnTemplate", "Gate")).toBe("pointTemplate");
		expect(typeOf("bot", "AddCond", "TF_COND_CRITBOOSTED")).toBe(
			"conditionName"
		);
		expect(typeOf("tank", "Model", "models/tank.mdl")).toBe("model");
		expect(typeOf("extraLoadoutClass", "Primary", "The Shortstop")).toBe(
			"item"
		);
	});

	test("the same key with a block opens the block", () => {
		const value = [{ key: "Name", value: "Gate" }];
		expect(controlOf("bot", { key: "SpawnTemplate", value })).toMatchObject({
			block: "spawnTemplate",
			type: "block",
		});
	});

	test("a block that is never one word stays as it was typed", () => {
		expect(controlOf("bot", { key: "ShootTemplate", value: "x" })).toBeNull();
	});

	test("a weapon in a weapon opens as a weapon", () => {
		expect(
			controlOf("customWeapon", { key: "Second Gun", value: [] })
		).toMatchObject({ block: "customWeapon", key: ANY_NAME, type: "block" });
		expect(typeOf("customWeapon", "damage bonus", "2")).toBe("attribute");
	});

	test("the search offers no key without a name", () => {
		const keys = pickableKeys("customWeapon", new Set()).map(({ key }) => key);
		expect(keys.length).toBeGreaterThan(0);
		expect(keys).not.toContain(ANY_NAME);
		expect(keys).not.toContain(ANY_BLOCK);
	});
});

describe("a key with a typo", () => {
	const node = { key: "Incremenet", value: "0.1" };

	test("is told the key it is close to", () => {
		expect(meantKey("extendedUpgrade", [node], node)).toBe("Increment");
	});

	test("is not when that key is set already", () => {
		const nodes = [node, { key: "Increment", value: "0.2" }];
		expect(meantKey("extendedUpgrade", nodes, node)).toBeNull();
	});

	test("known keys and keys like no other are left alone", () => {
		for (const key of ["Increment", "SomethingElse", "abc"]) {
			const other = { key, value: "1" };
			expect(meantKey("extendedUpgrade", [other], other)).toBeNull();
		}
	});
});
