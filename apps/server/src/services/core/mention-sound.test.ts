// What a player hears for a mention on titan.tf (#2013).
import { beforeEach, describe, expect, test } from "bun:test";

import {
	bell,
	call,
	db,
	makePlayer,
	type Player,
	setupPushDatabase,
} from "../push/testing/browsers";

const { clearFlagsCache } = await import("./flags");
const { MENTION_NEW_MS, newMentionSound } = await import("./mention-sound");
const { FeatureFlagModel, LoadoutSlotModel, ProfileModel, StoreItemModel } = db;

const TITAN = "free_titan";
/** The place of Discord in the free list. */
const DISCORD = 3;

setupPushDatabase();

beforeEach(async () => {
	await FeatureFlagModel.deleteMany({});
	clearFlagsCache();
});

const mention = (player: Player, type = "social.mention") =>
	bell(player, { category: "activity", type });

const choose = (player: Player, values: Record<string, unknown>) =>
	ProfileModel.updateOne(
		{ userId: player.id },
		{
			$set: Object.fromEntries(
				Object.entries(values).map(([key, value]) => [
					`gameSettings.${key}`,
					value,
				])
			),
		}
	);

/** Wears a Mention Sound item with this function. */
async function wear(player: Player, fn: string) {
	const item = await StoreItemModel.create({
		function: fn,
		name: `Mention Sound: ${fn}`,
		quality: "Common",
		type: "Mention Sound",
	});
	await LoadoutSlotModel.create({
		itemId: item._id,
		preset: 0,
		slot: 107,
		userId: player.id,
	});
}

const fileFor = async (player: Player) =>
	(await newMentionSound(player.id)).sound?.file;

describe("the sound of a new mention", () => {
	test("only the mentioned player hears it, on the site too", async () => {
		const [ann, bob] = await Promise.all([makePlayer(), makePlayer()]);
		const id = await mention(ann);
		const path = "/api/core/notifications/mention-sound";
		const heard = await call("GET", path, ann);
		expect(heard.status).toBe(200);
		expect(await heard.json()).toEqual({
			mention: id,
			sound: { file: TITAN, volume: 100 },
		});
		expect(await (await call("GET", path, bob)).json()).toEqual({
			mention: null,
			sound: null,
		});
		expect((await call("GET", path, null)).status).toBe(401);
	});

	test("the newest one, of every kind of mention and nothing else", async () => {
		const ann = await makePlayer();
		await bell(ann);
		expect((await newMentionSound(ann.id)).mention).toBeNull();
		for (const type of ["forum.mention", "social.group_mention"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one after the other
			const id = await mention(ann, type);
			expect((await newMentionSound(ann.id)).mention).toBe(id);
		}
	});

	test("an old mention makes no sound", async () => {
		const ann = await makePlayer();
		await mention(ann);
		const later = Date.now() + MENTION_NEW_MS + 1000;
		expect(await newMentionSound(ann.id, later)).toEqual({
			mention: null,
			sound: null,
		});
	});

	test("switched off, and the volume", async () => {
		const ann = await makePlayer();
		await mention(ann);
		await choose(ann, { mentionSoundVolume: 40 });
		expect((await newMentionSound(ann.id)).sound?.volume).toBe(40);
		await choose(ann, { mentionSounds: false });
		expect((await newMentionSound(ann.id)).sound).toBeNull();
	});

	test("the chosen free sound, Titan's own once staff switch it off", async () => {
		const ann = await makePlayer();
		await mention(ann);
		await choose(ann, { mentionSound: DISCORD });
		expect(await fileFor(ann)).toBe("free_discord");
		await FeatureFlagModel.create({
			enabled: false,
			key: "mentionSoundDiscord",
		});
		clearFlagsCache();
		expect(await fileFor(ann)).toBe(TITAN);
	});

	test("the item in the loadout plays instead, never one named as a free sound", async () => {
		const [ann, bob] = await Promise.all([makePlayer(), makePlayer()]);
		await Promise.all([mention(ann), mention(bob)]);
		await choose(ann, { mentionSound: DISCORD });
		await wear(ann, "wood_knock");
		expect(await fileFor(ann)).toBe("wood_knock");
		await wear(bob, "free_discord");
		expect(await fileFor(bob)).toBe(TITAN);
	});
});
