// biome-ignore-all lint/performance/useTopLevelRegex: each pattern is used once, next to the behaviour it pins
// One press opens a chest (#2028): Yes on "Open your chest now?" used to open
// the chest list, where the chest had to be found, picked and used. Now every
// way to open one goes through titan-items/chestopen.sp. Source pins: there is
// no SourcePawn VM in CI. What store.use gives and refuses is tested in
// apps/server/src/services/game/store.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"../../game/tf/addons/sourcemod/scripting"
);
const read = (path: string) =>
	readFileSync(join(SCRIPTING, path), "utf8").replaceAll("\r\n", "\n");

const open = read("titan-items/chestopen.sp");
const offer = read("titan-items/chestoffer.sp");
const backpack = read("titan-items/backpack.sp");
const contents = read("titan-items/chestcontents.sp");
const results = read("titan-items/actions_results.sp");

/** A top-level function, from its name to the closing brace in column 0. */
function fn(source: string, name: string): string {
	const m = new RegExp(
		`^[a-zA-Z ]*\\b${name}\\([^;]*?\\)\\n\\{[\\s\\S]*?^\\}`,
		"mu"
	).exec(source);
	if (!m) {
		throw new Error(`function ${name} not found`);
	}
	return m[0];
}

/** `parts` stand in `text` in this order. */
function inOrder(text: string, parts: string[]) {
	let at = -1;
	for (const part of parts) {
		const next = text.indexOf(part, at + 1);
		expect({ found: next > at, part }).toEqual({ found: true, part });
		at = next;
	}
}

describe("one press opens the chest", () => {
	test("Yes opens the offered chest or fragment, never a list", () => {
		const yes = fn(offer, "ChestOffer_Open");
		expect(yes).toContain(
			"ChestOpen_ByName(client, g_sChestOfferName[client]);"
		);
		expect(offer).not.toContain("Backpack_Open(");
		expect(offer).not.toContain("Inspect_Open(");
	});

	test("a level-up chest is found by its id, a supply chest or fragment by its exact name", () => {
		const refs = fn(open, "ChestOpen_LevelUpRef");
		expect(refs).toContain(
			'{ "Common Chest", "Uncommon Chest", "Rare Chest", "Epic Chest", "Legendary Chest" }'
		);
		expect(refs).toContain('{ "870", "2515", "2516", "2517", "2518" }');
		expect(fn(open, "ChestOpen_ByName")).toContain(
			"ChestOpen_ByRef(client, itemRef, name, ChestOpen_IsFragment(name), false);"
		);
		const matches = fn(open, "ChestOpen_Matches");
		expect(matches).toContain(
			"if (!ChestOpen_IsFunction(text) || ChestOpen_IsFragment(text) != s_Open[client].fragment)"
		);
		expect(matches).toContain("return StrEqual(text, s_Open[client].itemRef);");
		expect(matches).toContain(
			"return StrEqual(text, s_Open[client].name, false);"
		);
	});

	test("the chest list, Use and the contents open it too", () => {
		expect(fn(backpack, "Backpack_PickChest")).toContain(
			"ChestOpen_ByRef(client, item.itemRef, item.name, ChestOpen_IsFragment(item.itemFn), true);"
		);
		expect(fn(backpack, "Backpack_MenuHandler")).toContain(
			"g_Menu[client].view != View_Chests || !Backpack_PickChest(client, info)"
		);
		inOrder(fn(read("titan-items/inspect_panel.sp"), "Inspect_Use"), [
			"if (ChestOpen_IsFunction(g_Selected[client].itemFn))",
			"ChestOpen_ByRef(",
			"return;",
			"Call_StartForward(g_fwdItemUse);",
		]);
		expect(fn(contents, "Contents_Menu")).toContain(
			'menu.AddItem("#open", "[Open it]");'
		);
		expect(fn(contents, "Contents_Handler")).toContain("ChestOpen_ByRef(");
	});

	test("what is inside stays one press away in the chest list", () => {
		expect(fn(backpack, "Backpack_Build")).toContain(
			'menu.AddItem("#look", g_Menu[client].chestLook'
		);
		inOrder(fn(backpack, "Backpack_PickChest"), [
			"if (g_Menu[client].chestLook)",
			"Contents_Open(client, 0);",
			"return true;",
			"ChestOpen_ByRef(",
		]);
	});

	test("after the 18+ question the chest opens, not the list", () => {
		inOrder(fn(open, "ChestOpen_Start"), [
			"s_Open[client].askedAt = GetEngineTime();",
			'if (!TitanChest_CanOpen(client, s_Open[client].fragment, "sm_chests " ... CHEST_OPEN_ARG))',
			"return;",
			"ChestOpen_Read(client);",
		]);
		inOrder(fn(backpack, "Command_Chests"), [
			"if (!TitanChest_Command(client, gate))",
			"!ChestOpen_Resume(client, args)",
			"Backpack_OpenTyped(client, args, View_Chests);",
		]);
		expect(fn(open, "ChestOpen_Resume")).toMatch(
			/< CHEST_OPEN_REMEMBER\)\s*\{\s*ChestOpen_Start\(client\);/u
		);
	});
});

describe("one press opens one chest", () => {
	test("a second press while it opens is refused, before anything is asked or sent", () => {
		inOrder(fn(open, "ChestOpen_ByRef"), [
			"if (ChestOpen_IsOpening(client, itemRef, name))",
			"is already opening.",
			"return;",
			"ChestOpen_Start(client);",
		]);
	});

	test("a second press during the read replaces the first: its answer is dropped", () => {
		expect(fn(open, "ChestOpen_Start")).toContain("s_Open[client].press++;");
		expect(fn(open, "ChestOpen_Client")).toContain(
			"(s_Open[client].press & 0xFF) == (token & 0xFF) ? client : 0;"
		);
		for (const name of [
			"ChestOpen_OnCopies",
			"Timer_ChestOpenWait",
			"Timer_ChestOpenResult",
		]) {
			expect(fn(open, name)).toContain("ChestOpen_Client(token)");
		}
		expect(open.match(/TitanStore_UseItem\(/gu)?.length).toBe(1);
	});

	test("Open another waits for the five seconds of the server", () => {
		expect(open).toContain("#define CHEST_OPEN_COOLDOWN 5.1");
		inOrder(fn(open, "ChestOpen_Start"), [
			"if (!ChestOpen_MustWait(client))",
			"Titan_ShowLoading(",
			"CreateTimer(CHEST_OPEN_POLL, Timer_ChestOpenWait,",
		]);
	});
});

describe("a slow or failed opening", () => {
	test("the player sees that it is opening, and can ask again when it is slow", () => {
		const ask = fn(open, "ChestOpen_Read");
		expect(ask).toContain('"Opening your fragment" : "Opening your chest"');
		expect(ask).toContain("Titan_LoadingRetry(client, ChestOpen_Retry);");
	});

	test("a wait that was cancelled, covered or failed opens nothing and says so", () => {
		inOrder(fn(open, "ChestOpen_OnCopies"), [
			"!ChestOpen_StillWanted(client)",
			"return;",
			"if (status != 200 || body == null)",
			"It is still in your backpack.",
			"return;",
			"ChestOpen_Use(client, found, copies);",
		]);
		expect(fn(open, "ChestOpen_StillWanted")).toContain(
			"ChestOpen_NotOpened(client);"
		);
		expect(fn(open, "ChestOpen_NotOpened")).toContain(
			"was not opened. It is still in your backpack."
		);
	});

	test("every result frees the next press; a refused or late one opens no menu", () => {
		expect(fn(results, "Actions_OnUseResult")).toMatch(
			/\{\n\tChestOpen_OnResult\(client, applied, result\);/u
		);
		inOrder(fn(open, "ChestOpen_OnResult"), [
			"s_Open[client].usedAt = 0.0;",
			"if (!applied || result == null)",
			"return;",
			"if (since > CHEST_OPEN_LATE)",
			"return;",
			"Timer_ChestOpenResult",
		]);
		expect(open).not.toMatch(/LogMessage\([^;]*%[LN]/u);
	});

	test("titan-store says that the item was not used", () => {
		expect(fn(read("titan-store/use.sp"), "Use_ShowFailure")).toContain(
			'"Use too soon"'
		);
		expect(read("../translations/titan-store.phrases.txt")).toContain(
			"You cannot use another item yet. The item was not consumed."
		);
	});
});

describe("the result", () => {
	test("says what was inside, then offers the next one", () => {
		const menu = fn(open, "ChestOpen_ResultMenu");
		inOrder(menu, [
			"s_Open[client].lines);",
			"if (s_Open[client].left > 0)",
			'"Open another (%d left)"',
			'menu.AddItem("close", "Close");',
			'Titan_FitMenu(menu, "chest result");',
		]);
		expect(fn(open, "ChestOpen_ResultHandler")).toMatch(
			/StrEqual\(info, "again"\)\)\s*\{\s*ChestOpen_ByRef\(client, s_Open\[client\]\.itemRef/u
		);
	});

	test("never covers a menu the player opened", () => {
		expect(fn(open, "Timer_ChestOpenResult")).toContain(
			"GetClientMenu(client) == MenuSource_None"
		);
	});
});
