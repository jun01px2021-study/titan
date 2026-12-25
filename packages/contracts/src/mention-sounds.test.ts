// Mention Sounds (#2013): the free sounds, the shop's own and who may have them.
import { describe, expect, test } from "bun:test";

import { defaultFeatureFlags, isFeatureFlagKey } from "./flag-registry";
import {
	FREE_MENTION_SOUNDS,
	type FreeMentionSound,
	freeMentionSound,
	MENTION_SOUND_FOLDER,
	MENTION_SOUND_FUNCTION_FORMAT,
	MENTION_SOUND_ITEM_TYPE,
	MENTION_SOUNDS,
} from "./mention-sounds";
import { SOUND_SETTINGS } from "./sound-settings";
import { ITEM_KIND_BY_ID, itemKindOf } from "./staff-item-kinds";
import { isStrangeableItemType } from "./strange-tools";

const FREE: readonly FreeMentionSound[] = FREE_MENTION_SOUNDS;

describe("the free mention sounds", () => {
	test("Titan's own is first and is the default", () => {
		expect(FREE.map(({ name }) => name)).toEqual([
			"Titan",
			"Skype",
			"Microsoft Teams",
			"Discord",
			"WhatsApp",
			"Telegram",
			"Slack",
			"MSN Messenger",
			"ICQ",
			"Steam",
		]);
		const setting = SOUND_SETTINGS.find(({ key }) => key === "mentionSound");
		expect(setting).toMatchObject({ default: 0 });
	});

	test("staff can switch off every app sound, and never Titan's own", () => {
		const defaults = defaultFeatureFlags();
		for (const { flag } of FREE.slice(1)) {
			expect([flag, isFeatureFlagKey(flag)]).toEqual([flag, true]);
			expect(defaults).toMatchObject({ [String(flag)]: true });
		}
		expect(FREE[0]?.flag).toBeUndefined();
	});

	test("a sound that is switched off or unknown plays as Titan's own", () => {
		expect(freeMentionSound(3).name).toBe("Discord");
		expect(freeMentionSound(3, { mentionSoundDiscord: true }).name).toBe(
			"Discord"
		);
		expect(freeMentionSound(3, { mentionSoundDiscord: false }).name).toBe(
			"Titan"
		);
		expect(freeMentionSound(4, { mentionSoundDiscord: false }).name).toBe(
			"WhatsApp"
		);
		expect(freeMentionSound(99).name).toBe("Titan");
		expect(freeMentionSound(-1).name).toBe("Titan");
	});

	test("none of them can be an item", () => {
		for (const { slug } of FREE) {
			expect([slug, MENTION_SOUND_FUNCTION_FORMAT.test(slug)]).toEqual([
				slug,
				false,
			]);
			expect(MENTION_SOUNDS.some((sound) => sound.slug === slug)).toBe(false);
		}
	});
});

describe("the shop's mention sounds", () => {
	test("each has its own file and name, of the kind the game reads", () => {
		const total = MENTION_SOUNDS.length;
		expect(new Set(MENTION_SOUNDS.map((s) => s.slug)).size).toBe(total);
		expect(new Set(MENTION_SOUNDS.map((s) => s.name)).size).toBe(total);
		for (const { slug } of MENTION_SOUNDS) {
			expect(MENTION_SOUND_FUNCTION_FORMAT.test(slug)).toBe(true);
			expect(itemKindOf(MENTION_SOUND_ITEM_TYPE, slug)).toBe("mentionSound");
		}
	});

	test("the site plays them from the folder the game uses", () => {
		expect(ITEM_KIND_BY_ID.mentionSound.soundDir).toBe(MENTION_SOUND_FOLDER);
	});

	test("can be Strange, like everything with a loadout slot", () => {
		expect(isStrangeableItemType(MENTION_SOUND_ITEM_TYPE)).toBe(true);
	});
});
