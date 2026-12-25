// Mention Sounds (#2013) in the game: the plugin's sounds are those of the
// site, only the mentioned player hears one, at most once every 2 seconds, and
// not for a muted player or with the setting off. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	FREE_MENTION_SOUNDS,
	MENTION_SOUND_EVERY_MS,
	MENTION_SOUND_FOLDER,
	MENTION_SOUND_SLOT_ID,
	MENTION_SOUNDS,
} from "../../packages/contracts/src/mention-sounds";
import { loadoutSlotKeyOf } from "../../packages/game-contract/src/domains/items-slots";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");

const SLUG = /^\t"(free_\w+)",?$/gm;
const TELL_SECONDS = /#define MENTIONS_TELL_SECONDS ([\d.]+)/;

/** One function of a plugin file, from its signature to its closing brace. */
const body = (source: string, signature: string): string => {
	const start = source.indexOf(signature);
	expect([signature, start > -1]).toEqual([signature, true]);
	return source.slice(start, source.indexOf("\n}\n", start));
};

const effects = read("titan-effects/mentionsound.sp");
const cache = read("titan-effects/cache.sp");
const mentions = read("titan-chat/mentions.sp");
const heard = read("titan-chat/mention-sound.sp");

describe("the sounds in the plugin", () => {
	test("are the free ones of the site, in the same order", () => {
		expect([...effects.matchAll(SLUG)].map((match) => match[1])).toEqual(
			FREE_MENTION_SOUNDS.map(({ slug }) => slug)
		);
	});

	test("come from the folder of the slot, and players download them", () => {
		expect(loadoutSlotKeyOf(MENTION_SOUND_SLOT_ID)).toBe("mentionsound");
		const folder = `Titan2.1/Content/Items/${MENTION_SOUND_FOLDER}/`;
		expect(effects).toContain(`"${folder}%s.mp3"`);
		const downloads = read("titan-effects/voice.sp");
		for (const { slug } of [...FREE_MENTION_SOUNDS, ...MENTION_SOUNDS]) {
			expect(downloads).toContain(`"sound/${folder}${slug}.mp3"`);
		}
	});
});

describe("a mention sound", () => {
	const play = body(effects, "bool MentionSound_Play(int client)");

	test("is heard by the mentioned player only", () => {
		expect(play).toContain("Sound_ToClient(sound, client,");
		expect(play).not.toContain("MaxClients");
		const sound = body(heard, "void Mentions_Sound(int client)");
		expect(sound).toContain("TitanEffects_PlayMentionSound(client);");
		expect(sound).not.toContain("MaxClients");
	});

	test("plays only when the player is told, once every 2 seconds", () => {
		expect(Number(TELL_SECONDS.exec(mentions)?.[1]) * 1000).toBe(
			MENTION_SOUND_EVERY_MS
		);
		const tell = body(mentions, "bool Mentions_Tell(");
		expect(tell).toContain("< MENTIONS_TELL_SECONDS)\n\t{\n\t\treturn false;");
		expect(mentions).toContain(
			"g_bMentionSound[client][target] = Mentions_Tell(target, author);"
		);
		expect(read("titan-chat/global.sp")).toContain(
			"if (Mentions_Tell(target, name, server))"
		);
	});

	test("is silent for a muted or blocked author and with chat hidden", () => {
		const after = body(heard, "void Mentions_PlaySounds(");
		expect(after).toContain('answer.HasKey("hear")');
		expect(after).toContain("g_bMentionSound[author][target]");
		expect(after).toContain("!g_Cache[target].hideChat");
		expect(after).toContain("!IsClientMuted(target, author)");
	});

	test("is silent when switched off, and until the settings are known", () => {
		expect(play).toContain(
			"if (!g_Settings[client].mentionSounds || g_Settings[client].mute"
		);
		expect(cache).toContain("g_Settings[client].mentionSounds = false;");
		expect(cache).toContain('Cache_Setting(client, "mentionSounds", true)');
		expect(cache).toContain('Cache_Volume(client, "mentionSoundVolume")');
		const settings = read("titan-players/settings.sp");
		for (const key of ["mentionSounds", "mentionSoundVolume", "mentionSound"]) {
			expect(settings).toContain(`"${key}"`);
		}
	});
});
