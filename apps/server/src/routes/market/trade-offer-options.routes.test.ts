// "Send trade offer" on a profile (#1738) over HTTP: the four choices for
// Titan and Steam, asked as a stranger, a friend, a blocked player, a trade
// banned one, the player themselves and signed out. No answer but the click on
// Steam carries a trade link, and that one only for who may use it.
import { describe, expect, test } from "bun:test";
import { BlockModel, FollowModel, ProfileModel, TradeBanModel } from "@hype/db";

import type { SessionUser } from "../../testing/session-users";
import { errorCode } from "../../testing/test-client";
import { loadMarketRoutesSuite } from "./market-routes.fixtures";

const { call, makeUser } = await loadMarketRoutesSuite();

const STEAM_URL =
	"https://steamcommunity.com/tradeoffer/new/?partner=1&token=test_tok";
const NOTHING = { partner: null, steam: false, titan: false };

const befriend = (a: SessionUser, b: SessionUser) =>
	FollowModel.create([
		{ followeeId: b.id, followerId: a.id },
		{ followeeId: a.id, followerId: b.id },
	]);

/** A player with a Steam link and the choice for both, or none yet. */
async function makeOwner(choice?: string): Promise<SessionUser> {
	const owner = await makeUser({ gems: 5 });
	await ProfileModel.updateOne(
		{ userId: owner.id },
		{ $set: { tradeUrl: STEAM_URL } }
	);
	if (choice) {
		await choose(owner, choice);
	}
	return owner;
}

const choose = (owner: SessionUser, choice: string) =>
	ProfileModel.updateOne(
		{ userId: owner.id },
		{
			$set: {
				"settings.tradeOffersSteam": choice,
				"settings.tradeOffersTitan": choice,
			},
		}
	);

const secretOf = async (owner: SessionUser): Promise<string> => {
	const res = await call("GET", "/trades/url", { user: owner });
	return ((await res.json()) as { secret: string }).secret;
};

const optionsFor = async (viewer: SessionUser, owner: SessionUser) => {
	const res = await call("GET", `/trades/options/${owner.steamId}`, {
		user: viewer,
	});
	expect(res.status).toBe(200);
	const text = await res.text();
	expect(text).not.toContain("test_tok");
	expect(text).not.toContain("secret");
	return JSON.parse(text) as unknown;
};

const steamLink = (viewer: SessionUser, owner: SessionUser) =>
	call("GET", `/trades/steam/${owner.steamId}`, { user: viewer });

const statusFor = async (
	viewer: SessionUser,
	owner: SessionUser,
	secret = ""
) => {
	const res = await call(
		"GET",
		`/trades/partner?partner=${owner.id}&secret=${secret}`,
		{ user: viewer }
	);
	return ((await res.json()) as { status: string }).status;
};

const refusedSteam = async (viewer: SessionUser, owner: SessionUser) => {
	const res = await steamLink(viewer, owner);
	expect(res.status).toBe(403);
	expect(await errorCode(res)).toBe("OFFERS_CLOSED");
};

describe("who can send trade offers", () => {
	test("nobody chose: Unlisted, only the link works", async () => {
		const [owner, viewer] = [await makeOwner(), await makeUser()];
		await befriend(owner, viewer);
		expect(await optionsFor(viewer, owner)).toEqual(NOTHING);
		await refusedSteam(viewer, owner);
		expect(await statusFor(viewer, owner)).toBe("mismatch");
		expect(await statusFor(viewer, owner, await secretOf(owner))).toBe("ok");
	});

	test("Everyone: a stranger gets both, with or without the link", async () => {
		const [owner, viewer] = [await makeOwner("everyone"), await makeUser()];
		expect(await optionsFor(viewer, owner)).toEqual({
			partner: owner.id,
			steam: true,
			titan: true,
		});
		const link = await steamLink(viewer, owner);
		expect(link.status).toBe(200);
		expect(await link.json()).toEqual({ url: STEAM_URL });
		expect(await statusFor(viewer, owner)).toBe("ok");
		expect(await statusFor(viewer, owner, await secretOf(owner))).toBe("ok");
		const sent = await call("POST", "/trades", {
			body: { myGems: 1, partner: owner.id, theirGems: 1 },
			user: await makeUser({ gems: 5 }),
		});
		expect(sent.status).toBe(201);
	});

	test("Friends only: a friend gets both, a stranger not even with the link", async () => {
		const owner = await makeOwner("friends");
		const [friend, stranger] = [await makeUser(), await makeUser()];
		await befriend(owner, friend);
		const secret = await secretOf(owner);
		expect(await optionsFor(friend, owner)).toMatchObject({
			steam: true,
			titan: true,
		});
		expect((await steamLink(friend, owner)).status).toBe(200);
		expect(await statusFor(friend, owner)).toBe("ok");
		expect(await optionsFor(stranger, owner)).toEqual(NOTHING);
		await refusedSteam(stranger, owner);
		expect(await statusFor(stranger, owner, secret)).toBe("closed");
	});

	test("Friends only: following one way is not a friendship", async () => {
		const [owner, fan] = [await makeOwner("friends"), await makeUser()];
		await FollowModel.create({ followeeId: owner.id, followerId: fan.id });
		expect(await optionsFor(fan, owner)).toEqual(NOTHING);
	});

	test("Private: nobody, and the link is refused", async () => {
		const [owner, friend] = [await makeOwner("private"), await makeUser()];
		await befriend(owner, friend);
		const secret = await secretOf(owner);
		expect(await optionsFor(friend, owner)).toEqual(NOTHING);
		await refusedSteam(friend, owner);
		expect(await statusFor(friend, owner, secret)).toBe("closed");
		const sent = await call("POST", "/trades", {
			body: { myGems: 1, partner: owner.id, secret, theirGems: 1 },
			user: friend,
		});
		expect(sent.status).toBe(403);
		expect(await errorCode(sent)).toBe("OFFERS_CLOSED");
	});

	test("Titan and Steam are chosen apart", async () => {
		const [owner, viewer] = [await makeOwner("everyone"), await makeUser()];
		await ProfileModel.updateOne(
			{ userId: owner.id },
			{ $set: { "settings.tradeOffersTitan": "unlisted" } }
		);
		expect(await optionsFor(viewer, owner)).toEqual({
			partner: null,
			steam: true,
			titan: false,
		});
	});
});

describe("Everyone still leaves out", () => {
	test("a visitor: 401", async () => {
		const owner = await makeOwner("everyone");
		const [options, link] = await Promise.all([
			call("GET", `/trades/options/${owner.steamId}`),
			call("GET", `/trades/steam/${owner.steamId}`),
		]);
		expect([options.status, link.status]).toEqual([401, 401]);
	});

	test("the player themselves", async () => {
		const owner = await makeOwner("everyone");
		expect(await optionsFor(owner, owner)).toEqual(NOTHING);
		await refusedSteam(owner, owner);
	});

	test("both sides of a block", async () => {
		const [owner, viewer] = [await makeOwner("everyone"), await makeUser()];
		await BlockModel.create({ blockedId: viewer.id, blockerId: owner.id });
		expect(await optionsFor(viewer, owner)).toEqual(NOTHING);
		await refusedSteam(viewer, owner);
		expect(await statusFor(viewer, owner)).toBe("closed");
		await choose(viewer, "everyone");
		expect(await optionsFor(owner, viewer)).toEqual(NOTHING);
	});

	test("a trade ban on either side", async () => {
		const [owner, viewer] = [await makeOwner("everyone"), await makeUser()];
		await TradeBanModel.create({
			createdAt: new Date(),
			expiresAt: null,
			issuedById: owner.id,
			reason: "Scamming",
			steamId: viewer.steamId,
			userId: viewer.id,
		});
		expect(await optionsFor(viewer, owner)).toEqual(NOTHING);
		await refusedSteam(viewer, owner);
		await choose(viewer, "everyone");
		expect(await optionsFor(owner, viewer)).toEqual(NOTHING);
	});

	test("Titan with a private inventory, Steam without a Steam link", async () => {
		const [owner, viewer] = [await makeOwner("everyone"), await makeUser()];
		await ProfileModel.updateOne(
			{ userId: owner.id },
			{ $set: { "settings.privateInventory": true } }
		);
		expect(await optionsFor(viewer, owner)).toMatchObject({
			steam: true,
			titan: false,
		});
		await ProfileModel.updateOne(
			{ userId: owner.id },
			{ $set: { tradeUrl: "https://example.com/?token=test_tok" } }
		);
		expect(await optionsFor(viewer, owner)).toEqual(NOTHING);
	});
});
