// The website's copy of the weapon lists is made from the config files the
// servers read (#1706).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import {
	BASES,
	baseFile,
	baseLines,
	basePath,
	plainName,
	plainNumber,
} from "./balance-base";

for (const id of Object.keys(BASES) as (keyof typeof BASES)[]) {
	test(`${id}: run \`bun run balance:base\` when its config file changes`, () => {
		expect(readFileSync(basePath(id), "utf8")).toBe(baseFile(id));
	});
}

test("skins with the same stats are one weapon, others keep their name", () => {
	const block = (key: string, name: string, value: string) =>
		`"${key}" //${name}\n{\n"damage bonus" "${value}"\n}`;
	expect(
		baseLines(
			`"list"\n{\n${[
				block("tf_weapon_bat", "Bat", "11"),
				block("190", "Strange Bat", "11"),
				block("660", "Festive Bat", ".5"),
			].join("\n")}\n}`
		)
	).toEqual([
		"Bat | tf_weapon_bat,190 | damage bonus=11",
		"Festive Bat | 660 | damage bonus=0.5",
	]);
});

test("the later block and the later line count, and names can come from another list", () => {
	expect(
		baseLines(
			`"list"\n{\n"1"\n{\n"damage bonus" "2"\n}\n"1" //Bottle\n{\n"damage bonus" "3"\n"Damage Bonus" "4"\n}\n"2"\n{\n}\n}`,
			new Map([["2", "Bat"]])
		)
	).toEqual(["Bottle | 1 | Damage Bonus=4", "Bat | 2"]);
});

test("names lose what makes a copy a copy, numbers read as the game does", () => {
	expect(plainName("Silver Botkiller Knife Mk.I")).toBe("Knife");
	expect(plainName("The Kukri")).toBe("Kukri");
	expect([plainNumber(""), plainNumber(".2"), plainNumber("1.50")]).toEqual([
		"0",
		"0.2",
		"1.5",
	]);
});
