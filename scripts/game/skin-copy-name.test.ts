// The gold copies of the Golden skin are never gear and their item name never
// shows (game/tf/addons/sourcemod/scripting/titan-cosmetics/skin_copy.sp and
// skin_apply.sp, include/titan/skin-copy.inc, issue #1594): each copy has the
// item level Rafmod passes over, set once the copy is worn and gold; the loops
// over worn items skip copies; and auto-upgrade logs that it bought nothing
// for them. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const HELPER_LEVEL = /^#define SKIN_HELPER_LEVEL TITAN_SKIN_HELPER_LEVEL$/mu;
const LEVEL = /^#define TITAN_SKIN_HELPER_LEVEL 414918$/mu;
const COPY_ITEM = /^#define TITAN_SKIN_COPY_ITEM 169$/mu;
const WEAPON_AS_HAT = /SkinApply_GiveItem\([^;]*, weapon\);/u;
const GOLD_ITEM = /^#define SKIN_COPY_GOLD_ITEM TITAN_SKIN_COPY_ITEM$/mu;

const ROOT = join(import.meta.dir, "..", "..");
const SCRIPTING = join(ROOT, "game/tf/addons/sourcemod/scripting");
const read = (path: string): string =>
	readFileSync(join(SCRIPTING, path), "utf8");
const APPLY = read("titan-cosmetics/skin_apply.sp");
const COPY = read("titan-cosmetics/skin_copy.sp");
const ITEMS = read("titan-mvm/autoupgrade-items.sp");
const SPEND = read("titan-mvm/autoupgrade-spend.sp");
const X1000 = readFileSync(
	join(ROOT, "game/server/plugins/tf2x1000.sp"),
	"utf8"
);

/** The text of a function, up to the brace that closes it at column 0. */
function body(source: string, signature: string): string {
	const start = source.indexOf(signature);
	const end = source.indexOf("\n}", start);
	if (start < 0 || end < 0) {
		throw new Error(`missing ${signature}`);
	}
	return source.slice(start, end);
}

describe("the gold copies of the Golden skin are never gear (#1594)", () => {
	test("Rafmod passes over the item level that every copy and skin gets", () => {
		expect(APPLY).toMatch(HELPER_LEVEL);
		const hide = body(APPLY, "void SkinApply_HideName(");
		expect(hide).toContain('"m_iEntityLevel"');
		// SetEntProp would write one byte of it, as the network sends 8 bits.
		expect(hide).toContain(
			"SetEntData(wearable, offset, SKIN_HELPER_LEVEL, 4)"
		);
		expect(body(APPLY, "int SkinApply_GiveWearable(")).toContain(
			"SkinApply_HideName(wearable);"
		);
	});

	test("the level comes after the item is worn and gold, so the gold stays", () => {
		const make = body(COPY, "int SkinCopy_Make(");
		const given = make.indexOf("SkinApply_GiveItem(");
		const gold = make.indexOf('"m_iItemDefinitionIndex", SKIN_COPY_GOLD_ITEM');
		const hidden = make.indexOf("SkinApply_HideName(copy);");
		expect(given).toBeGreaterThan(0);
		expect(gold).toBeGreaterThan(given);
		expect(hidden).toBeGreaterThan(gold);
	});

	test("a cover is put on as a plain hat, so it never takes the slot of a weapon", () => {
		// Rafmod notes the item of a slot as it is put on, and lists that one by
		// name after an upgrade, whatever its level is.
		const give = body(APPLY, "int SkinApply_GiveItem(");
		const hat = give.indexOf('"m_iItemDefinitionIndex", SKIN_WEARABLE_ITEM');
		const worn = give.indexOf("SDKCall(g_hSDKEquipWearable");
		const back = give.indexOf('"m_iItemDefinitionIndex", item', worn);
		expect(hat).toBeGreaterThan(0);
		expect(worn).toBeGreaterThan(hat);
		expect(back).toBeGreaterThan(worn);
		expect(body(COPY, "int SkinCopy_Make(")).toMatch(WEAPON_AS_HAT);
	});

	test("the plugins know a copy by the item it is made as, or by its item level", () => {
		const include = read("include/titan/skin-copy.inc");
		expect(include).toMatch(COPY_ITEM);
		expect(include).toMatch(LEVEL);
		const is = body(include, "stock bool TitanSkinCopy_Is(");
		expect(is).toContain("== TITAN_SKIN_COPY_ITEM");
		// All 4 bytes: our own gold models are made as a plain hat.
		expect(is).toContain(
			"GetEntData(wearable, offset, 4) == TITAN_SKIN_HELPER_LEVEL"
		);
		expect(COPY).toMatch(GOLD_ITEM);
	});

	test("the loops over worn items skip copies", () => {
		for (const loop of [
			body(ITEMS, "int AutoUpgrade_ItemIn("),
			body(read("titan-players/look.sp"), "static int Look_Collect("),
			body(read("titan-legends/spawn-items.sp"), "void Spawn_StripWearables("),
			body(X1000, "void ApplyAllItemStats("),
		]) {
			expect(loop).toContain('"tf_wearable*"');
			expect(loop).toContain("TitanSkinCopy_Is(entity)");
		}
	});

	test("auto-upgrade logs the copies it skipped and what it bought on them", () => {
		const session = body(SPEND, "static void AutoUpgrade_Session(");
		const before = session.indexOf(
			"AutoUpgrade_SkinCopies(client, s_iAutoCopyAttrs);"
		);
		expect(before).toBeGreaterThan(0);
		expect(session.indexOf("AutoUpgrade_LogCopies(client);")).toBeGreaterThan(
			before
		);
		const log = body(SPEND, "static void AutoUpgrade_LogCopies(");
		expect(log).toContain("upgrades - s_iAutoCopyAttrs");
		expect(log).toContain(
			"gold copies of the Golden skin (item %d), upgrades bought on them: %s"
		);
		// Read from the copies themselves, not a fixed 0.
		expect(body(ITEMS, "int AutoUpgrade_SkinCopies(")).toContain(
			"TF2Attrib_ListDefIndices(entity, attrs)"
		);
	});
});
