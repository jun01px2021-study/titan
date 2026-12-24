// The prop skins (titan-cosmetics/skin_prop.sp, issues #367 and #1837): the
// resupply locker, the cactus, the fridge and the water barrel are props of the maps, shown in place of the hidden class model.
// Also that the plugin, the server and the site list the same Titan+ skins.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	PLUS_SKINS,
	plusSkinFiles,
} from "../../apps/web/src/components/commerce/plus-skins";
import { SKIN_MODELS_PLUS } from "../../packages/game-contract/src/domains/presentation-gamemodes/cosmetic-options";

const ROOT = join(import.meta.dir, "..", "..");
const SCRIPTING = join(ROOT, "game/tf/addons/sourcemod/scripting");
const read = (path: string): string =>
	readFileSync(join(SCRIPTING, path), "utf8").replaceAll("\r\n", "\n");
const DATA = read("titan-cosmetics/skin_data.sp");
const APPLY = read("titan-cosmetics/skin_apply.sp");
const PROP = read("titan-cosmetics/skin_prop.sp");
const HIDES = '"m_nRenderFX", SKIN_RENDERFX_HIDDEN)';

const QUOTED = /"([^"]+)"/g;
/** The strings of a table of skin_data.sp. */
const table = (name: string): string[] => {
	const start = DATA.indexOf(`char ${name}[][] =`);
	const block = DATA.slice(start, DATA.indexOf("};", start));
	return [...block.matchAll(QUOTED)].map((match) => match[1] ?? "");
};
/** The text of a function, up to the brace that closes it at column 0. */
const body = (source: string, signature: string): string => {
	const start = source.indexOf(`\n${signature}`);
	const end = source.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`missing ${signature}`);
	}
	return source.slice(start, end);
};

describe("the Titan+ skins", () => {
	test("the server allows the models the menu offers", () => {
		expect(table("g_sSkinPlus")).toEqual([...SKIN_MODELS_PLUS]);
		expect(table("g_sSkinPlusNames")).toHaveLength(SKIN_MODELS_PLUS.length);
	});

	test("each skin on the site is in the menu and has a picture", () => {
		for (const { file, name } of PLUS_SKINS) {
			expect(table("g_sSkinPlusNames")).toContain(name);
			const picture = file === "skeleton" ? "skeleton-red" : file;
			expect(
				existsSync(
					join(ROOT, "apps/web/public/art/tf2/skins", `${picture}.webp`)
				)
			).toBe(true);
		}
	});

	test("a skin without a converted model asks for no file", () => {
		const converted = PLUS_SKINS.filter(({ model }) => model !== null);
		expect(plusSkinFiles()).toHaveLength(converted.length);
		expect(plusSkinFiles().every((file) => file.endsWith(".glb"))).toBe(true);
	});
});

describe("the prop skins (#367)", () => {
	test("each prop is a Titan+ skin of every class", () => {
		const props = table("g_sSkinProp");
		expect(props).toHaveLength(4);
		for (const model of props) {
			expect(table("g_sSkinPlus")).toContain(model);
		}
	});

	test("a prop never becomes the player's model, so the hitboxes stay", () => {
		expect(PROP).not.toContain("SetCustomModel");
		const put = body(APPLY, "void SkinApply_Put(");
		expect(put.indexOf("SkinProp_Put(")).toBeGreaterThan(0);
		expect(put.indexOf("SkinProp_Put(")).toBeLessThan(
			put.indexOf("SetCustomModel")
		);
		expect(PROP).toContain('DispatchKeyValue(prop, "solid", "0");');
	});

	test("the class's body is hidden last, once the prop is there", () => {
		expect(PROP.split(HIDES)).toHaveLength(2);
		const put = body(PROP, "void SkinProp_Put(");
		expect(put.indexOf("if (prop == -1)")).toBeLessThan(put.indexOf(HIDES));
		expect(put).toContain(HIDES);
	});

	test("it goes with the skin, and the body shows when it is taken", () => {
		expect(body(APPLY, "void SkinApply_KillWearable(")).toContain(
			"SkinProp_Kill(client);"
		);
		expect(body(PROP, "void SkinProp_OnDestroyed(")).toContain(
			'"m_nRenderFX", 0)'
		);
		expect(
			body(read("titan-cosmetics.sp"), "public void OnEntityDestroyed(")
		).toContain("SkinProp_OnDestroyed(entity);");
	});

	test("an uber shows on the class's body", () => {
		expect(body(PROP, "void SkinProp_Put(")).toContain(
			"if (SkinProp_Ubered(client))"
		);
		expect(body(APPLY, "void SkinApply_OnCondition(")).toContain(
			"SkinProp_OnUber(client);"
		);
	});
});
