// The picture of a Titan 3D avatar (#1833): the player's see-through look on
// the backdrop item they wear, the team wall without one. It follows the
// backdrop without a new save, and its pictures leave storage with it.
import { describe, expect, test } from "bun:test";
import { AVATAR_PICTURE_SIZE } from "@hype/contracts/avatar-choice";
import { titanLook } from "@hype/contracts/avatar-look";

import {
	db,
	keyOf,
	makeUser,
	objects,
	PUBLIC_URL,
	registerMediaUploadSuite,
	type SessionUser,
	uploaded,
} from "../media/testing/kit";
import { webpChunks } from "../page-background/sniff";
import { png } from "../page-background/testing/pictures";

const { equipFlair } = await import("../flair/flair");
const { chooseAvatar } = await import("./avatar-choice");
const { syncAllAvatarLooks } = await import("./avatar-look");

registerMediaUploadSuite();

const { FlairUnlockModel, ProfileModel, UserModel } = db;
const LOOKS = "looks/";

/** A player who owns `items` and saved a look with something see-through. */
async function withLook(...items: string[]) {
	const user = await makeUser();
	await FlairUnlockModel.create(
		items.map((itemId) => ({ itemId, steamId: user.steamId }))
	);
	const cut = await uploaded(
		user,
		png(AVATAR_PICTURE_SIZE, AVATAR_PICTURE_SIZE, { alpha: true })
	);
	const { avatar } = await chooseAvatar(user.id, {
		kind: "loadout",
		team: "blu",
		tfClass: "spy",
		upload: cut.id,
	});
	return { avatar, cut, user };
}

/** The picture every page, share card and the game reads. */
async function shown({ id }: SessionUser): Promise<string> {
	const [profile, account] = await Promise.all([
		ProfileModel.findOne({ userId: id }).lean(),
		UserModel.findById(id).lean(),
	]);
	expect(account?.image).toBe(profile?.avatar ?? "");
	return profile?.avatar ?? "";
}

const drawnKeys = () =>
	[...objects.keys()].filter((key) => key.startsWith(LOOKS));

const pictureAt = (address: string): Uint8Array => {
	const object = objects.get(address.slice(PUBLIC_URL.length + 1));
	if (!object) {
		throw new Error(`nothing stored for ${address}`);
	}
	return object.bytes;
};

describe("the picture of a Titan 3D avatar", () => {
	test("is on the team wall without a backdrop, never see-through", async () => {
		const { avatar, cut, user } = await withLook();
		expect(await shown(user)).toBe(avatar);
		expect(titanLook(avatar)).toEqual({
			backdrop: undefined,
			cut: cut.url,
			team: "blu",
		});
		const types = [...webpChunks(pictureAt(avatar))].map(({ type }) => type);
		expect(types).not.toContain("ALPH");
		expect(types).not.toContain("VP8L");
	});

	test("follows the backdrop that is put on, changed and taken off", async () => {
		const {
			avatar: wall,
			cut,
			user,
		} = await withLook("backdrop-stage", "backdrop-sunburst");
		const seen = [wall];
		for (const id of ["backdrop-stage", "backdrop-sunburst"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one change after another
			await equipFlair(user.steamId, "backdrop", id);
			const avatar = await shown(user);
			expect(titanLook(avatar)).toEqual({
				backdrop: id,
				cut: cut.url,
				team: "blu",
			});
			seen.push(avatar);
		}
		const pictures = seen.map((avatar) =>
			Buffer.from(pictureAt(avatar)).toString("base64")
		);
		expect(new Set(pictures).size).toBe(3);

		await equipFlair(user.steamId, "backdrop", null);
		expect(await shown(user)).toBe(wall);
		expect(drawnKeys()).toHaveLength(3);
	});

	test("the job puts right a backdrop that went another way", async () => {
		const { avatar: wall, user } = await withLook("backdrop-stage");
		await equipFlair(user.steamId, "backdrop", "backdrop-stage");
		await ProfileModel.updateOne(
			{ userId: user.id },
			{ $unset: { "flair.backdrop": 1 } }
		);
		expect((await syncAllAvatarLooks(new Date())).changed).toBeGreaterThan(0);
		expect(await shown(user)).toBe(wall);
		expect((await syncAllAvatarLooks(new Date())).changed).toBe(0);
	});

	test("its pictures go when the player shows another avatar", async () => {
		const { cut, user } = await withLook();
		expect(drawnKeys()).toHaveLength(1);
		await chooseAvatar(user.id, { kind: "steam" });
		expect(drawnKeys()).toEqual([]);
		expect(objects.has(keyOf(cut))).toBe(false);
	});
});
