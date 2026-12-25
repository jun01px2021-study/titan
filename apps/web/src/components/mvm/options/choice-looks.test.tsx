/// <reference types="bun" />

// No choice of a mission file's keys is text only (#1618).
import { describe, expect, test } from "bun:test";
import { blockKeys, KEY_BLOCKS } from "@hype/contracts/mvm/catalog/keys";
import { renderToStaticMarkup } from "react-dom/server";

import {
	CLASS_OPTIONS,
	choiceGroup,
	choiceOptions,
	hasChoiceLook,
	optionsFor,
	SLOT_OPTIONS,
	TRAIT_OPTIONS,
} from "./choice-looks";

const WITH_CHOICES = KEY_BLOCKS.flatMap((block) =>
	blockKeys(block)
		.filter((info) => info.choices)
		.map((info) => ({ block, info }))
);

describe("the picture of a choice", () => {
	test("every choice of every key has one of its own", () => {
		const bare = WITH_CHOICES.flatMap(({ block, info }) =>
			(info.choices ?? [])
				.filter(({ value }) => !hasChoiceLook(info.key, value))
				.map(({ value }) => `${block}.${info.key}: ${value}`)
		);
		expect(WITH_CHOICES.length).toBeGreaterThan(0);
		expect(bare).toEqual([]);
	});

	test("every option is drawn with it", () => {
		const options = [
			...WITH_CHOICES.flatMap(({ info }) => choiceOptions(info)),
			...CLASS_OPTIONS,
			...SLOT_OPTIONS,
			...TRAIT_OPTIONS,
		];
		const bare = options.filter(
			({ icon }) => renderToStaticMarkup(icon) === ""
		);
		expect(bare.map(({ label }) => label)).toEqual([]);
	});

	test("a word that is no choice has none, whatever it is", () => {
		expect(choiceGroup("TeamNum", "constructor")).toBeNull();
		expect(choiceGroup("constructor", "red")).toBeNull();
		expect(hasChoiceLook("Skill", "Godlike")).toBe(false);
	});
});

describe("the options of a value", () => {
	test("keep the value as the file has it", () => {
		const slots = optionsFor(SLOT_OPTIONS, "PRIMARY");
		expect(slots).toHaveLength(SLOT_OPTIONS.length);
		expect(slots[0]?.value).toBe("PRIMARY");
	});

	test("keep a value the list does not have", () => {
		const slots = optionsFor(SLOT_OPTIONS, "left hand");
		expect(slots).toHaveLength(SLOT_OPTIONS.length + 1);
		expect(slots.at(-1)).toMatchObject({
			label: "left hand",
			value: "left hand",
		});
	});

	test("add nothing for no value", () => {
		expect(optionsFor(SLOT_OPTIONS, "")).toHaveLength(SLOT_OPTIONS.length);
	});
});
