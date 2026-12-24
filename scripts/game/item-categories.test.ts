// The item types of the in-game backpack (titan-items/categories.sp, #234):
// they come from the API, and the lists built into the plugin, which serve
// while the API is away, say the same. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	ITEM_TYPE_COMMANDS,
	itemTypeMenuLabel,
} from "../../packages/contracts/src/item-type-menu";
import { itemTypeName } from "../../packages/contracts/src/item-type-names";
import {
	SHOP_ITEM_CATEGORIES,
	type ShopCategory,
} from "../../packages/contracts/src/shop-categories";
import { LOADOUT_SLOTS } from "../../packages/game-contract/src/domains/items-slots";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

const CATEGORIES = read("titan-items/categories.sp");
const SLOTS = read("titan-items/slots.sp");
const STRING = /"(?<text>[^"]*)"/gu;

/** The strings of `name[]… = { … };`. */
function strings(source: string, name: string): string[] {
	const start = source.indexOf(`${name}[`);
	const end = source.indexOf("\n};", start);
	expect(start).toBeGreaterThan(-1);
	expect(end).toBeGreaterThan(start);
	const code = source.slice(start, end).replaceAll(/\/\/.*/gu, "");
	return [...code.matchAll(STRING)].map((m) => m[1] ?? "");
}

/** The defined number of slots.sp. */
const size = (name: string) =>
	Number(new RegExp(`#define ${name} (\\d+)`, "u").exec(SLOTS)?.[1]);

const isType = (type: string): type is ShopCategory =>
	SHOP_ITEM_CATEGORIES.some((category) => category === type);

describe("item types in titan-items (#234)", () => {
	test("the menus are built from the API's list", () => {
		expect(CATEGORIES).toContain('#define CATEGORIES_PATH "/item-categories"');
		expect(read("titan-items/backpack_filters.sp")).toContain(
			"Categories_AddItems(menu);"
		);
		const main = read("titan-items.sp");
		expect(main.split("Categories_Fetch();").length).toBe(3);
		expect(main.indexOf("Slots_Init();")).toBeLessThan(
			main.indexOf("Categories_Init();")
		);
	});

	test("the built-in commands are those of the API", () => {
		const cells = strings(CATEGORIES, "g_TypeCommands");
		expect(cells.length % 3).toBe(0);
		for (let i = 0; i < cells.length; i += 3) {
			const [command = "", shown = "", type = ""] = cells.slice(i, i + 3);
			if (!isType(type)) {
				throw new Error(`${command}: no such type ${type}`);
			}
			expect(shown).toBe(itemTypeName(type));
			expect(ITEM_TYPE_COMMANDS[type]).toContain(command.replace("sm_", ""));
		}
	});

	test("the built-in type list has only types of the site", () => {
		const cells = strings(CATEGORIES, "g_TypeFilters");
		for (let i = 0; i < cells.length; i += 2) {
			const type = cells[i] ?? "";
			expect(isType(type)).toBe(true);
		}
		expect(cells).toContain("Battle Cries");
		expect(itemTypeMenuLabel("Battle Call")).toBe("Battle Cries");
	});

	test("the built-in slots are slots of the API, and the others fit", () => {
		const keys = strings(SLOTS, "g_BuiltinSlots");
		expect(keys.length).toBe(size("BUILTIN_SLOTS"));
		const all = Object.keys(LOADOUT_SLOTS);
		expect(keys.filter((key) => !all.includes(key))).toEqual([]);
		expect(all.length).toBeLessThanOrEqual(size("SLOT_COUNT"));
	});

	test("the loadout menu starts the API's slots on a page of their own", () => {
		const rows = strings(SLOTS, "g_MenuSlots");
		expect(rows.length).toBe(size("MENU_SLOTS"));
		expect(rows.length % 6).toBe(0);
	});
});
