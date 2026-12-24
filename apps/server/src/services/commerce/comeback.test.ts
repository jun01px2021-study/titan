// Comeback codes (#538): who counts as a returning player, and one code per
// return even when two are redeemed at once.
import { describe, expect, test } from "bun:test";

import { CouponClaimModel, ProfileModel, ServerConnectModel } from "@hype/db";

import { createCoupon, redeemCoupon } from "./coupons";
import {
	makeUser,
	type Oid,
	profileOf,
	race,
	setupTestDb,
} from "./test-helpers";

const DAY_MS = 86_400_000;
const NOW = new Date("2026-06-15T12:00:00.000Z");
const ago = (days: number) => new Date(NOW.getTime() - days * DAY_MS);

setupTestDb("comeback");

let seq = 0;
async function comebackCode(awayDays = 60): Promise<string> {
	seq += 1;
	const code = `BACK-${seq}`;
	await createCoupon(
		{
			awayDays,
			code,
			comments: "",
			reward: { amount: 40, type: "gems" },
			uses: 0,
			validSeconds: 0,
		},
		null,
		ago(1)
	);
	return code;
}

/** A player who joined a server on each of these days (days before NOW). */
async function playedOn(...days: number[]): Promise<Oid> {
	const user = await makeUser();
	await joined(user, ...days);
	return user;
}

async function joined(user: Oid, ...days: number[]): Promise<void> {
	const steamId = (await profileOf(user))?.steamId;
	await ServerConnectModel.collection.insertMany(
		days.map((day) => ({ createdAt: ago(day), steamId }))
	);
	await ProfileModel.updateOne(
		{ userId: user },
		{ $max: { lastPlayedAt: ago(Math.min(...days)) } }
	);
}

const redeem = (user: Oid, code: string, now = NOW) =>
	redeemCoupon(user, code, now);
const gemsOf = async (user: Oid) => (await profileOf(user))?.gems;

describe("who can redeem a comeback code", () => {
	test("a player who is away long enough, not one who just played", async () => {
		const code = await comebackCode();
		const away = await playedOn(200, 61);
		await redeem(away, code);
		expect(await gemsOf(away)).toBe(40);

		const regular = await playedOn(59, 30, 3);
		await expect(redeem(regular, code)).rejects.toMatchObject({
			code: "NOT_AWAY",
		});
		expect(await gemsOf(regular)).toBe(0);
		// A refused redeem leaves no claim behind.
		expect(await CouponClaimModel.countDocuments({ userId: regular })).toBe(0);
	});

	test("in the first 14 days back, not later", async () => {
		const code = await comebackCode();
		const justBack = await playedOn(100, 10, 2);
		await redeem(justBack, code);
		expect(await gemsOf(justBack)).toBe(40);

		const backAWhile = await playedOn(100, 15, 2);
		await expect(redeem(backAWhile, code)).rejects.toMatchObject({
			code: "NOT_AWAY",
		});
	});

	test("a new player is not a returning one; an old account is", async () => {
		const code = await comebackCode();
		const never = await makeUser();
		await expect(redeem(never, code)).rejects.toMatchObject({
			code: "NOT_AWAY",
		});
		const firstWeek = await playedOn(5, 1);
		await expect(redeem(firstWeek, code)).rejects.toMatchObject({
			code: "NOT_AWAY",
		});
		// From the old site, with no date left of their last game.
		const old = await makeUser({}, { legacyId: 7_700_001 });
		await redeem(old, code);
		expect(await gemsOf(old)).toBe(40);
	});

	test("a code for everyone asks nothing of the player", async () => {
		const code = await comebackCode(0);
		const never = await makeUser();
		await redeem(never, code);
		expect(await gemsOf(never)).toBe(40);
	});
});

describe("one comeback code per return", () => {
	test("a second code is refused, also when both are sent at once", async () => {
		const codes = [await comebackCode(), await comebackCode()];
		const user = await playedOn(100);
		const { failed, ok } = await race(2, (i) =>
			redeem(user, codes[i] as string)
		);
		expect(ok).toHaveLength(1);
		expect(failed).toMatchObject([{ code: "COMEBACK_USED" }]);
		expect(await gemsOf(user)).toBe(40);
		expect(await CouponClaimModel.countDocuments({ userId: user })).toBe(1);
	});

	test("the next long break counts again", async () => {
		const [first, second] = [await comebackCode(), await comebackCode()];
		const user = await playedOn(100);
		await redeem(user, first);
		await joined(user, 0);
		const later = new Date(NOW.getTime() + 61 * DAY_MS);
		await redeem(user, second, later);
		expect(await gemsOf(user)).toBe(80);
	});
});
