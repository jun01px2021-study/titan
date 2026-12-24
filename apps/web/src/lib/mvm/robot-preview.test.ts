import { describe, expect, test } from "bun:test";

import type { KvNode } from "./keyvalues";
import { type Bot, newBot } from "./mission";
import { carriedBy, previewOf, weaponSlotOf } from "./robot-preview";

const robot = (patch: Partial<Bot>): Bot => ({ ...newBot(), ...patch });

const SLOTS: Readonly<Record<string, string>> = {
	"Fists of Steel": "melee",
	Pyrovision: "cosmetic",
};
const slotOf = (name: string) => SLOTS[name] ?? null;

const carried = (bot: Bot, templates: readonly KvNode[] = []) =>
	carriedBy(previewOf(bot, templates), slotOf);

describe("the robot preview", () => {
	test("a weapon limit names the slot in its hands", () => {
		const limited = (weaponRestrictions: Bot["weaponRestrictions"]) =>
			weaponSlotOf(robot({ weaponRestrictions }));
		expect(limited("MeleeOnly")).toBe("melee");
		expect(limited("")).toBeUndefined();
		const rafmod = { key: "WeaponRestrictions", value: "PDAOnly" };
		expect(weaponSlotOf(robot({ extra: [rafmod] }))).toBeUndefined();
	});

	test("a plain robot has its class's health, size and weapons", () => {
		const bot = robot({ botClass: "Heavyweapons" });
		expect(previewOf(bot)).toMatchObject({
			cls: "heavy",
			health: 300,
			kind: "Heavy",
			outside: false,
			size: 1,
		});
		expect(carried(bot).map(({ name }) => name)).toEqual([
			"TF_WEAPON_MINIGUN",
			"TF_WEAPON_SHOTGUN_HWG",
			"TF_WEAPON_FISTS",
		]);
	});

	test("an item takes the place of the stock one, a hat comes last", () => {
		const bot = robot({
			botClass: "Heavyweapons",
			itemAttributes: [
				{
					attributes: [{ id: "b", name: "damage bonus", value: "2" }],
					id: "a",
					item: "fists of steel",
				},
				{
					attributes: [
						{ id: "d", name: "set item tint RGB", value: "15132390" },
						{ id: "e", name: "attach particle effect", value: "13" },
						{ id: "f", name: "Item Style Override", value: "1" },
					],
					id: "c",
					item: "Pyrovision",
				},
			],
			items: ["Pyrovision", "Fists of Steel", "Fists of Steel"],
			weaponRestrictions: "MeleeOnly",
		});
		expect(carried(bot)).toEqual([
			{ hat: false, name: "TF_WEAPON_MINIGUN", stats: [], used: false },
			{ hat: false, name: "TF_WEAPON_SHOTGUN_HWG", stats: [], used: false },
			{
				hat: false,
				name: "Fists of Steel",
				stats: [{ text: "+100% damage bonus", tone: "good" }],
				used: true,
			},
			{ hat: true, name: "Pyrovision", stats: [], used: true },
		]);
	});

	test("the mission's template counts, one from a file leaves gaps", () => {
		const templates: KvNode[] = [
			{
				key: "Boss",
				value: [
					{ key: "Class", value: "Soldier" },
					{ key: "Attributes", value: "MiniBoss" },
					{ key: "Health", value: "9000" },
				],
			},
		];
		const own = robot({ botClass: "", template: "Boss" });
		expect(previewOf(own, templates)).toMatchObject({
			health: 9000,
			kind: "Giant Soldier",
			outside: false,
			size: 1.75,
		});
		const file = robot({ botClass: "", template: "T_TFBot_Giant_Pyro" });
		expect(previewOf(file)).toMatchObject({
			cls: "pyro",
			health: null,
			kind: "Giant Pyro",
			outside: true,
		});
		expect(carried(file)).toEqual([]);
	});
});
