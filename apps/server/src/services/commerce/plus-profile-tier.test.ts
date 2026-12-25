// The Titan+ tier on a profile (#534): only while Titan+ runs, only from the
// first whole month on, and never on a private profile.
//   cd apps/server && bun test src/services/commerce/plus-profile-tier.test.ts
import { describe, expect, test } from "bun:test";

import { DonationModel, PLUS_MONTH_MS, UserModel } from "@hype/db";

import { getProfileView } from "../social/profiles";
import { extendPlus } from "./plus";
import { profilePlusTier } from "./plus-profile-tier";
import { makeUser, type Oid, profileOf, setupTestDb } from "./test-helpers";

setupTestDb("plus-profile-tier");

const M = PLUS_MONTH_MS;
const DAY = 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms);

/** A paid stretch of Titan+ that began at `at`. */
async function pay(userId: Oid, months: number, at: Date) {
	await extendPlus(userId, months * M, null, at);
	await DonationModel.create({
		amountCents: 500 * months,
		currency: "USD",
		date: at,
		months,
		type: "plus",
		userId,
	});
}

const tierOf = async (userId: Oid) =>
	profilePlusTier(userId, (await profileOf(userId))?.plusUntil);

describe("profilePlusTier", () => {
	test("a player who never had Titan+ has no tier", async () => {
		expect(await tierOf(await makeUser())).toBeNull();
	});

	test("the first month has no tier yet", async () => {
		const u = await makeUser();
		await pay(u, 3, ago(10 * DAY));
		expect(await tierOf(u)).toBeNull();
	});

	test("the tier counts the months used, not the months paid ahead", async () => {
		const u = await makeUser();
		await pay(u, 24, ago(12 * M + DAY));
		expect(await tierOf(u)).toBe("gold");
	});

	test("the tier goes when Titan+ ends", async () => {
		const u = await makeUser();
		await pay(u, 12, ago(12 * M + DAY));
		expect(await tierOf(u)).toBeNull();
	});
});

describe("the profile", () => {
	async function member(extra: Record<string, unknown> = {}) {
		const u = await makeUser({}, extra);
		const steamId = String((await profileOf(u))?.steamId);
		await UserModel.create({
			_id: u,
			email: `${steamId}@steam.invalid`,
			name: "member",
			steamId,
		});
		await pay(u, 6, ago(3 * M + DAY));
		return steamId;
	}

	test("carries the tier for a visitor who is not signed in", async () => {
		const view = await getProfileView(await member(), null);
		expect(view).toMatchObject({ isPrivate: false, plusTier: "bronze" });
	});

	test("a private profile does not", async () => {
		const steamId = await member({ settings: { privateProfile: true } });
		const view = await getProfileView(steamId, null);
		expect(view).toMatchObject({ isPrivate: true, viewable: false });
		expect(view).not.toHaveProperty("plusTier");
	});
});
