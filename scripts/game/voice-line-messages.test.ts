// Voice Line Message (#302): titan-chat puts the item's text in the chat line
// of a voice command. Source pins; the rules of the text are tested in
// item-effects.test.ts. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { itemEffectOf } from "../../packages/contracts/src/item-effects";

const voice = readFileSync(
	join(
		import.meta.dir,
		"..",
		"..",
		"game/tf/addons/sourcemod/scripting/titan-chat/voice.sp"
	),
	"utf8"
).replaceAll("\r\n", "\n");

const TOKEN = /"((?:#Voice_Menu_\w+)?)"/g;
const SLOT = /TITAN_FX_SLOT_\w+/g;
const NOT_WORD = /\W/g;
const NOT_DIGIT = /\D/g;

const rowOf = (cell: string): number => Number(cell.replace(NOT_DIGIT, ""));

/** The rows of `static const ... <name>[]... = { ... };`. */
function table(name: string): string {
	const start = voice.indexOf(`${name}[]`);
	return voice.slice(voice.indexOf("{", start), voice.indexOf("};", start));
}

describe("Voice Line Message in titan-chat", () => {
	const slots = itemEffectOf("Voice Line Message")?.slots ?? [];
	const tokens = [...table("g_sVoiceTokens").matchAll(TOKEN)].map((m) => m[1]);
	const rows = table("g_iVoiceLineItems").split(",").map(rowOf);

	test("every slot is the voice command of its name", () => {
		expect(tokens).toHaveLength(27);
		expect(slots).toHaveLength(8);
		expect(rows.map((row) => tokens[row])).toEqual(
			slots.map(
				(s) =>
					`#Voice_Menu_${s.label.replace("Voice: ", "").replace(NOT_WORD, "")}`
			)
		);
		expect(table("g_sVoiceLineSlots").match(SLOT) ?? []).toEqual(
			slots.map((s) => `TITAN_FX_SLOT_${s.key.toUpperCase()}`)
		);
	});

	test("a gagged player has the game's words, a line has its cooldown", () => {
		const item = voice.indexOf("static bool Voice_ItemText(");
		expect(item).toBeGreaterThan(-1);
		const gag = voice.indexOf("Chat_IsGagged(client)", item);
		expect(gag).toBeGreaterThan(item);
		expect(voice.indexOf("TitanFx_Read(", item)).toBeGreaterThan(gag);
		expect(voice.split("RequestFrame(Frame_VoiceLine").length).toBe(2);
		expect(voice.split("Voice_Queue(client, index, players").length).toBe(3);
	});

	test("only teammates who show voice commands read it", () => {
		expect(voice).toContain("GetClientTeam(target) != GetClientTeam(client)");
		expect(voice).toContain("IsClientMuted(target, client)");
		expect(voice).toContain("!g_Cache[target].voiceChat");
		expect(voice).toContain("RangeType_Audibility");
	});
});
