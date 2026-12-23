/// <reference types="bun" />

// The numbers of a mission file in words (#919, #1618).
import { describe, expect, test } from "bun:test";
import {
	blockKeys,
	KEY_BLOCKS,
	type KeyInfo,
} from "@hype/contracts/mvm/catalog/keys";

import { fieldSays, numberSays, timeSays } from "./key-units";

const NUMBERS = KEY_BLOCKS.flatMap((block) =>
	blockKeys(block)
		.filter(({ type }) => type === "number")
		.map((info) => ({ block, info }))
);

function keyOf(block: string, key: string): KeyInfo {
	const found = NUMBERS.find(
		(entry) => entry.block === block && entry.info.key === key
	);
	if (!found) {
		throw new Error(`no number ${block}.${key}`);
	}
	return found.info;
}

const said = (block: string, key: string, value: string) =>
	numberSays(keyOf(block, key), value);

describe("a number in words", () => {
	test("says times", () => {
		expect(timeSays(1)).toBe("1 second");
		expect(timeSays(0.5)).toBe("0.5 seconds");
		expect(timeSays(90)).toBe("1 min 30 s");
		expect(timeSays(120)).toBe("2 min");
		expect(timeSays(9999)).toBe("No limit");
		expect(timeSays(-1)).toBe("");
		expect(said("waveSpawn", "WaitBetweenSpawns", "15")).toBe("15 seconds");
	});

	test("says money, robots, health and shares", () => {
		expect(said("waveSpawn", "TotalCurrency", "1500")).toBe("1,500 credits");
		expect(said("waveSpawn", "TotalCount", "1")).toBe("1 robot");
		expect(said("tank", "Health", "20000")).toBe("20,000 health");
		expect(said("schedule", "StealthDamageReduction", "0.8")).toBe("80%");
	});

	test("says what the explanation has for that number", () => {
		expect(said("bot", "Scale", "1")).toBe("Normal robot");
		expect(said("bot", "Scale", "1.75")).toBe("1.75 times");
		expect(said("tank", "Speed", "75")).toBe("Normal");
		expect(said("schedule", "TextPrintTime", "0")).toBe("Off");
		expect(said("interruptAction", "WaitUntilDone", "0")).toBe("");
		expect(said("bot", "MoveBehindEnemy", "1")).toBe("250 units");
	});

	test("says the game's own value while the field is empty", () => {
		const limit = keyOf("schedule", "RobotLimit");
		expect(fieldSays(limit, "")).toBe("Default: 22 robots");
		expect(fieldSays(limit, "30")).toBe("30 robots");
		expect(fieldSays(keyOf("waveSpawn", "TotalCount"), "")).toBe("");
	});

	test("has nothing to say about what is not a number", () => {
		expect(said("tank", "Health", "$health$")).toBe("");
	});

	test("stays short enough for a phone", () => {
		const long = NUMBERS.flatMap(({ block, info }) =>
			["", "-1", "0", "1", "2", "3", "5", "12000"]
				.map((value) => fieldSays(info, value))
				.filter((text) => text.length > 32)
				.map((text) => `${block}.${info.key}: ${text}`)
		);
		expect(long).toEqual([]);
	});
});
