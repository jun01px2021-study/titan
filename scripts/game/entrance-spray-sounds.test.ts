// Entrance Themes (#303) and Spray Sounds (#306) in the game: the sounds of
// titan-effects are those of the shop, a theme plays once with the join line,
// and a listener's sound settings are respected. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	ENTRANCE_THEMES,
	type GameSound,
	SPRAY_SOUNDS,
} from "../../packages/contracts/src/entrance-spray-sounds";
import {
	ROUND_MUSIC,
	ROUND_START_MUSIC,
} from "../../packages/contracts/src/round-music";
import {
	LOADOUT_SLOTS,
	loadoutSlotKeyOf,
} from "../../packages/game-contract/src/domains/items-slots";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

const ROW = /^\t"(.+)",?$/gm;
const FILE_LENGTH = 96;

/** One function of a plugin file, from its signature to its closing brace. */
const body = (source: string, signature: string): string => {
	const start = source.indexOf(signature);
	expect([signature, start > -1]).toEqual([signature, true]);
	return source.slice(start, source.indexOf("\n}\n", start));
};

/** A looped track needs its length to the millisecond. */
const rows = (
	slot: string,
	sounds: readonly GameSound[],
	digits = 1
): string[] =>
	sounds.map(
		({ file, seconds, slug }) =>
			`${slot}|${slug}|${file}|${seconds.toFixed(digits)}`
	);

describe("the sounds in the plugin", () => {
	const stock = read("titan-effects/stocksounds.sp");

	test("are those of the shop, with the slots of the game contract", () => {
		const start = stock.indexOf("s_sStockSounds[][] =");
		const table = stock.slice(start, stock.indexOf("};", start));
		expect([...table.matchAll(ROW)].map((match) => match[1])).toEqual([
			...rows("entrancetheme", ENTRANCE_THEMES),
			...rows("spraysound", SPRAY_SOUNDS),
			...rows("roundstartmusic", ROUND_START_MUSIC),
			...rows("roundmusic", ROUND_MUSIC, 3),
		]);
		expect(loadoutSlotKeyOf(87)).toBe("entrancetheme");
		expect(loadoutSlotKeyOf(88)).toBe("spraysound");
		expect(LOADOUT_SLOTS.spraysound).toMatchObject({
			category: "Spray Sound",
		});
	});

	test("fit the plugin's buffers", () => {
		expect(stock).toContain(`char parts[4][${FILE_LENGTH}];`);
		for (const { file } of [
			...ENTRANCE_THEMES,
			...SPRAY_SOUNDS,
			...ROUND_START_MUSIC,
			...ROUND_MUSIC,
		]) {
			expect(file.length).toBeLessThan(FILE_LENGTH);
		}
	});
});

describe("entrance themes (#303)", () => {
	const connect = read("titan-players/connect.sp");
	const entrance = read("titan-effects/entrance.sp");

	test("play after the join line, which a map change does not print", () => {
		const message = body(connect, "public Action Timer_ConnectMessage(");
		const line = message.indexOf("joined from");
		expect(line).toBeGreaterThan(-1);
		expect(
			message.indexOf("TitanEffects_PlayEntranceTheme(client);")
		).toBeGreaterThan(line);
		expect(connect.split("TitanEffects_PlayEntranceTheme(").length).toBe(2);
		const loaded = body(connect, "void Connect_OnPlayerLoaded(");
		expect(loaded.indexOf("Timer_ConnectMessage")).toBeGreaterThan(
			loaded.indexOf("if (!g_bTransition[client])")
		);
	});

	test("reach only players who want them, at their volume", () => {
		const emit = body(entrance, "static void Entrance_Emit(");
		expect(emit).toContain("g_Settings[i].entranceThemes");
		expect(emit).toContain("Sound_ToClient(");
		const sound = body(read("titan-effects/sound.sp"), "void Sound_ToClient(");
		expect(sound).toContain("if (!g_Settings[client].mute)");
		expect(sound).toContain("g_Settings[client].volume * scale");
	});

	test("can be muted, and are until a player's settings are known", () => {
		expect(read("titan-players/settings.sp")).toContain('"entranceThemes"');
		const cache = read("titan-effects/cache.sp");
		expect(body(cache, "void Cache_Reset(")).toContain(
			"g_Settings[client].entranceThemes = false;"
		);
		expect(body(cache, "void Cache_Load(")).toContain(
			'Cache_Setting(client, "entranceThemes", true)'
		);
	});
});

describe("spray sounds (#306)", () => {
	const own = read("titan-effects/spraysound.sp");

	test("who has item sounds off keeps the normal sound", () => {
		const play = body(own, "int SpraySound_Play(");
		expect(play).toContain("g_Settings[listener].mute");
		expect(play).toContain("rest[kept++] = listener;");
		expect(play).toContain("g_Settings[listener].volume");
	});

	test("both kinds of spray use it", () => {
		const place = body(read("titan-effects/spray.sp"), "void Spray_Place(");
		expect(place).toContain("SpraySound_Play(client, viewers, total, others)");
		expect(place).not.toContain("EmitSound(viewers");
		expect(own).toContain('#define SPRAYSOUND_STOCK "player/sprayer.wav"');
		expect(body(own, "public Action Hook_SprayCan(")).toContain(
			"SpraySound_Play(sprayer, clients, numClients, rest)"
		);
	});
});
