// Mention Sounds (#2013): what a player hears when somebody mentions them, in
// game and on titan.tf. Only the mentioned player hears it.
//
// Everybody picks a free sound: Titan's own, or one named after an app. The
// app sounds are free picks and nothing else: never an item, so never sold,
// dropped or traded. A Mention Sound item in the loadout slot plays instead;
// its `function` is the name of its file, one of ours (MENTION_SOUNDS) or one a
// creator made in the Item Designer.
//
// Every file is tf/sound/Titan2.1/Content/Items/107/<slug>.mp3, at most 3
// seconds and all equally loud. The game's copy of the free list is
// titan-effects/mentionsound.sp; scripts/game/mention-sounds.test.ts keeps the
// two the same.
//
// Pure data: web, native and the server import this file.
import type { GameSoundQuality } from "./entrance-spray-sounds";

/** The stored item type; the names of its items start with it. */
export const MENTION_SOUND_ITEM_TYPE = "Mention Sound";
export const MENTION_SOUND_SLOT_ID = 107;
/** The folder of the files under Titan2.1/Content/Items: the slot's number. */
export const MENTION_SOUND_FOLDER = MENTION_SOUND_SLOT_ID;
export const MENTION_SOUND_MAX_SECONDS = 3;
/** One mention sound per player in this time, as the in-game mention itself. */
export const MENTION_SOUND_EVERY_MS = 2000;

export interface FreeMentionSound {
	/** The feature flag staff switch it off with. Titan's own has none. */
	flag?: `mentionSound${string}`;
	name: string;
	slug: string;
}

/**
 * The free sounds. The place in this list is the stored number of the
 * `mentionSound` setting: only add at the end.
 */
export const FREE_MENTION_SOUNDS = [
	{ name: "Titan", slug: "free_titan" },
	{ flag: "mentionSoundSkype", name: "Skype", slug: "free_skype" },
	{ flag: "mentionSoundTeams", name: "Microsoft Teams", slug: "free_teams" },
	{ flag: "mentionSoundDiscord", name: "Discord", slug: "free_discord" },
	{ flag: "mentionSoundWhatsapp", name: "WhatsApp", slug: "free_whatsapp" },
	{ flag: "mentionSoundTelegram", name: "Telegram", slug: "free_telegram" },
	{ flag: "mentionSoundSlack", name: "Slack", slug: "free_slack" },
	{ flag: "mentionSoundMsn", name: "MSN Messenger", slug: "free_msn" },
	{ flag: "mentionSoundIcq", name: "ICQ", slug: "free_icq" },
	{ flag: "mentionSoundSteam", name: "Steam", slug: "free_steam" },
] as const satisfies readonly FreeMentionSound[];

/** A sound file's name; the free ones can never be an item. */
export const MENTION_SOUND_FUNCTION_FORMAT = /^(?!free_)[A-Za-z0-9_-]{1,64}$/;

/** The free sound of a stored number: Titan's own for a number that is none or is switched off. */
export function freeMentionSound(
	choice: number,
	flags: Readonly<Partial<Record<string, boolean>>> = {}
): FreeMentionSound {
	const sound: FreeMentionSound | undefined = FREE_MENTION_SOUNDS[choice];
	return sound && !(sound.flag && flags[sound.flag] === false)
		? sound
		: FREE_MENTION_SOUNDS[0];
}

export interface MentionSound {
	/** What the player hears, to follow "you hear". */
	hear: string;
	/** The item's name after its type. */
	name: string;
	quality: GameSoundQuality;
	/** The item's `function`. */
	slug: string;
}

/**
 * Our own sounds in the shop. A new one is a new row at the END: the row
 * number gives the shop item its legacy id.
 */
export const MENTION_SOUNDS: readonly MentionSound[] = [
	{
		hear: "two knocks on wood",
		name: "Wood Knock",
		quality: "Common",
		slug: "wood_knock",
	},
	{
		hear: "a drop of water",
		name: "Water Drop",
		quality: "Common",
		slug: "water_drop",
	},
	{
		hear: "three notes on a marimba",
		name: "Marimba",
		quality: "Uncommon",
		slug: "marimba",
	},
	{
		hear: "a coin from an old arcade game",
		name: "Arcade Coin",
		quality: "Uncommon",
		slug: "arcade_coin",
	},
	{
		hear: "a music box",
		name: "Music Box",
		quality: "Rare",
		slug: "music_box",
	},
	{
		hear: "the ping of a sonar",
		name: "Sonar",
		quality: "Rare",
		slug: "sonar",
	},
	{
		hear: "a run of crystal glasses",
		name: "Crystal Glasses",
		quality: "Epic",
		slug: "crystal_glasses",
	},
	{
		hear: "a golden fanfare",
		name: "Golden Fanfare",
		quality: "Legendary",
		slug: "golden_fanfare",
	},
];
