// pets_tf2 (#366): a pet that is an item shown as a player skin. The list of looks is in the contract, in the plugin
// and, by its numbers, in pets.cfg: here all three are the same. The pins below keep what a look may not change.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { petSpecies } from "../../packages/contracts/src/pets/species";
import { PET_LOOKS } from "../../packages/game-contract/src";

const ROOT = join(import.meta.dir, "..", "..");
const read = (rel: string) =>
	readFileSync(join(ROOT, rel), "utf8").replaceAll("\r\n", "\n");
const pets = (file: string) => read(`game/server/plugins/pets_tf2/${file}.sp`);

const PLUGIN = read("game/server/plugins/pets_tf2.sp");
const ITEM = pets("item");
const LOOKS = pets("looks");
const MENUS = pets("menus");

const PET_BLOCK = /\n\t"(\d+)"\s*\n\t\{(.*?)\n\t\}/gs;
const MODEL = /\n\t\t"model"\s+"([^"]*)"/;
const MODELS = new Map(
	[
		...read("game/tf/addons/sourcemod/configs/pets.cfg").matchAll(PET_BLOCK),
	].map(([, number, block]) => [Number(number), MODEL.exec(block ?? "")?.[1]])
);
const COMMENT = /\/\/.*$/gm;
const NUMBER = /\d+/g;
const FREE = /#define LOOKS_FREE (\d+)/;

/** The body of a SourcePawn function, from its signature to the closing brace. */
const body = (source: string, signature: string): string => {
	const start = source.indexOf(`\n${signature}\n{`);
	if (start === -1) {
		throw new Error(`${signature} not found`);
	}
	return source.slice(start, source.indexOf("\n}", start));
};

/** `first` is in `source`, and before `then`. */
const inOrder = (source: string, first: string, then: string) => {
	expect(source).toContain(first);
	expect(source.indexOf(first)).toBeLessThan(source.indexOf(then));
};

describe("the looks of a pet", () => {
	test("are the skins that have a pet of the same model", () => {
		expect(PET_LOOKS.length).toBeGreaterThan(0);
		for (const { model, species } of PET_LOOKS) {
			expect(MODELS.get(species), `pet ${species}`).toBe(model);
			expect(petSpecies(species), `pet ${species}`).toBeTruthy();
		}
	});

	test("are the same in the plugin, the free ones first", () => {
		const start = LOOKS.indexOf("int g_Looks[] = {");
		expect(start).toBeGreaterThan(-1);
		const list = LOOKS.slice(
			LOOKS.indexOf("{", start),
			LOOKS.indexOf("};", start)
		);
		expect(list.replace(COMMENT, "").match(NUMBER)?.map(Number)).toEqual(
			PET_LOOKS.map(({ species }) => species)
		);
		const free = Number(FREE.exec(LOOKS)?.[1]);
		expect(PET_LOOKS.map(({ plus }) => !plus)).toEqual(
			PET_LOOKS.map((_, n) => n < free)
		);
	});
});

describe("a pet shown as a skin", () => {
	test("is the one in the Pet slot, and falls back to its own look", () => {
		expect(body(PLUGIN, "int OwnPet(int client)")).toContain(
			"return Item_Shown(client);"
		);
		const shown = body(ITEM, "int Item_Shown(int client)");
		expect(shown).toContain("PetExists(g_Item[client].look)");
		expect(shown).toContain("Item_Species(client)");
	});

	test("changes while its owner plays, and does not wear the skin of its species", () => {
		expect(
			body(ITEM, "static void ReadSlot(int client, PetItem item)")
		).toContain('ITEM_PET ... "look"');
		expect(body(ITEM, "bool Item_Same(PetItem a, PetItem b)")).toContain(
			"a.look == b.look"
		);
		expect(body(ITEM, "int Pet_Skin(int client, int type)")).toContain(
			"type == species"
		);
	});

	test("keeps its name and species in the menus", () => {
		expect(
			body(ITEM, "void Pet_Name(int client, char[] name, int maxlength)")
		).not.toContain(".look");
		expect(MENUS).toContain("Pet_Title(client, type, line, sizeof line);");
		expect(
			body(
				ITEM,
				"void Pet_Title(int client, int type, char[] text, int maxlength)"
			)
		).toContain("g_Pet[Item_Kind(client, type)].name");
	});
});

describe("Change Look", () => {
	const pick = body(LOOKS, "static void Look_Pick(int client, int n)");

	test("is only for a player with a pet item", () => {
		inOrder(
			body(MENUS, "void ShowMain(int client)"),
			"if (!Item_Filled(client))",
			"return;",
			'menu.AddItem("6", "Change Look");'
		);
		inOrder(
			body(LOOKS, "void ShowLooks(int client, int first = 0)"),
			"if (!Item_Filled(client))",
			"new Menu("
		);
	});

	test("refuses a Titan+ skin before anything is sent, by the status of now", () => {
		inOrder(pick, "Access_Check(client);", "Look_Allowed(client, n)");
		inOrder(pick, "Look_Allowed(client, n)", "RoleMenu_Refuse(");
		inOrder(pick, "RoleMenu_Refuse(", "TitanAPI_EmitWithCallback(");
	});

	test("sends one choice at a time, and keeps none for later", () => {
		inOrder(pick, "< LOOK_WAIT", "TitanAPI_EmitWithCallback(");
		expect(pick).toContain('payload.SetString("kind", "petLook");');
		expect(pick).toContain("TitanEmit_Immediate | TitanEmit_FailIfOffline");
	});
});
