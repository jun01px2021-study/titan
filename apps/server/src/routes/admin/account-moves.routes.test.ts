// Moving a player to another Steam account (#246) over HTTP: the preview, the
// move, a repeated and a double request, what refuses it, and the lock. The
// background part is tested in services/admin/account-moves/sweep.test.ts.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	spyOn,
	test,
} from "bun:test";
import { randomUUID } from "node:crypto";
import type {
	AccountMovePreview,
	AccountMoveResult,
} from "@hype/contracts/account-moves";
import type { AdminUserDetail } from "@hype/contracts/admin";

import {
	type Cast,
	call,
	db,
	errorCode,
	inDays,
	makeUser,
	setUpCast,
	type TestUser,
	tearDown,
} from "../../testing/staff-people-harness";

const { onSteamSignIn } = await import("@hype/auth/lib/profile");
const { auth } = await import("../../services");

const {
	AccountModel,
	AccountMoveModel,
	BanModel,
	EmailAddressModel,
	InventoryItemModel,
	ProfileModel,
	RateLimitModel,
	ServerLogModel,
	SessionModel,
	StoreItemModel,
	TradeOfferModel,
	UserModel,
} = db;

const REASON = "Lost the old Steam account";
/** A Steam account nobody signed in with. */
const NOBODY = "76561198299999999";

let cast: Cast;
let player: TestUser;
let target: TestUser;

const pathOf = (user: TestUser) => `/api/admin/users/${user.id}/move`;

const preview = (user = cast.root, to = target.steamId) =>
	call("GET", `${pathOf(player)}/preview?to=${to}`, { user });

const move = (body: Record<string, unknown> = {}, user = cast.root) =>
	call("POST", pathOf(player), {
		body: {
			confirm: target.steamId,
			reason: REASON,
			toSteamId: target.steamId,
			...body,
		},
		key: randomUUID(),
		user,
	});

/** What a first sign-in with Steam leaves. */
const linkSteam = (user: TestUser) =>
	AccountModel.create({
		accountId: user.steamId,
		providerId: "steam",
		userId: user.id,
	});

/** Give the player a confirmed address and a linked Discord account. */
const addOtherSignIns = () =>
	Promise.all([
		EmailAddressModel.create({
			address: "player@example.com",
			userId: player.id,
			verifiedAt: new Date(),
		}),
		AccountModel.create({
			accountId: `discord-${player.id}`,
			providerId: "discord",
			userId: player.id,
			username: "player.one",
		}),
	]);

const otherLinksLeft = () =>
	AccountModel.countDocuments({ providerId: "discord", userId: player.id });

/** Run `meanwhile` as another request would, late in the transaction. */
const duringTheMove = (meanwhile: () => Promise<unknown>) => {
	const create = AccountMoveModel.create.bind(AccountMoveModel) as (
		...args: unknown[]
	) => Promise<unknown>;
	return spyOn(AccountMoveModel, "create").mockImplementationOnce((async (
		...args: unknown[]
	) => {
		await meanwhile();
		return await create(...args);
	}) as never);
};

const id = (user: TestUser) => new db.mongoose.Types.ObjectId(user.id);
const newId = () => new db.mongoose.Types.ObjectId();

/** An item row as the tables hold it; hooks and defaults do not matter here. */
const giveItem = (user: TestUser, itemId = newId()) =>
	InventoryItemModel.collection.insertOne({
		itemId,
		steamId: user.steamId,
		userId: id(user),
	});

const ban = (user: TestUser, expiresAt?: Date) =>
	BanModel.create({
		expiresAt,
		lengthSeconds: expiresAt ? 3600 : 0,
		permanent: !expiresAt,
		reason: "Aimbot",
		steamId: user.steamId,
	});

const steamIdOf = async (user: TestUser) =>
	(await UserModel.findById(user.id).lean())?.steamId;

async function expectUntouched() {
	expect(await steamIdOf(player)).toBe(player.steamId);
	expect(await steamIdOf(target)).toBe(target.steamId);
	expect(await AccountMoveModel.countDocuments({ userId: player.id })).toBe(0);
	expect(await SessionModel.countDocuments({ userId: player.id })).toBe(1);
}

/** The move is refused, and the answer names what is in the way. */
async function expectRefused(where: "blockers" | "clashes", row: object) {
	const shown = (await (await preview()).json()) as AccountMovePreview;
	expect(shown.ready).toBe(false);
	expect(shown[where]).toContainEqual(expect.objectContaining(row));
	const res = await move();
	expect(res.status).toBe(409);
	const { error } = (await res.json()) as {
		error: { code: string; details: Record<string, unknown[]> };
	};
	expect(error.code).toBe("MOVE_REFUSED");
	expect(error.details[where]).toContainEqual(expect.objectContaining(row));
	await expectUntouched();
}

beforeAll(async () => {
	cast = await setUpCast();
}, 60_000);
beforeEach(async () => {
	await RateLimitModel.deleteMany({});
	player = await makeUser("user");
	target = await makeUser("user");
	await linkSteam(target);
	await ProfileModel.updateOne(
		{ userId: player.id },
		{ $set: { credits: 1234, gems: 50, score: 900, tradeUrl: "old-link" } }
	);
	await giveItem(player);
	await giveItem(player);
});
afterAll(tearDown, 60_000);

describe("the preview", () => {
	test("counts what the player keeps and writes nothing", async () => {
		const res = await preview();
		expect(res.status).toBe(200);
		const shown = (await res.json()) as AccountMovePreview;
		expect(shown).toMatchObject({
			blockers: [],
			clashes: [],
			player: { id: player.id, steamId: player.steamId },
			ready: true,
			target: { id: target.id, steamId: target.steamId },
		});
		expect(shown.balances).toMatchObject({ credits: 1234, gems: 50 });
		expect(shown.moves).toContainEqual({
			capped: false,
			collection: "store_inventory",
			count: 2,
		});
		await expectUntouched();
	});

	test("lists what else the player can sign in with", async () => {
		const before = (await (await preview()).json()) as AccountMovePreview;
		expect(before.signIns).toMatchObject({ email: null, links: [] });
		await addOtherSignIns();
		const shown = (await (await preview()).json()) as AccountMovePreview;
		expect(shown.signIns).toMatchObject({
			email: "player@example.com",
			links: [{ provider: "discord", username: "player.one" }],
		});
	});

	test("is for owners only, like the move", async () => {
		expect((await preview(cast.admin)).status).toBe(403);
		expect((await move({}, cast.admin)).status).toBe(403);
		await expectUntouched();
	});
});

describe("the move", () => {
	test("puts the player on the new Steam account with everything they have", async () => {
		await ban(player, inDays(-1));
		const res = await move();
		expect(res.status).toBe(200);
		const body = (await res.json()) as AccountMoveResult;
		expect(body.repeated).toBe(false);
		expect(body.move).toMatchObject({
			fromSteamId: player.steamId,
			locked: false,
			reason: REASON,
			shellUserId: target.id,
			toSteamId: target.steamId,
			userId: player.id,
		});

		expect(await UserModel.findById(player.id).lean()).toMatchObject({
			email: `${target.steamId}@steam.invalid`,
			steamId: target.steamId,
		});
		const profile = await ProfileModel.findOne({ userId: player.id }).lean();
		expect(profile).toMatchObject({
			credits: 1234,
			gems: 50,
			score: 900,
			steamId: target.steamId,
			// It led to the old Steam account.
			tradeUrl: "",
		});
		const items = await InventoryItemModel.countDocuments({
			userId: player.id,
		});
		expect(items).toBe(2);
		const login = await AccountModel.findOne({
			accountId: target.steamId,
			providerId: "steam",
		}).lean();
		expect(String(login?.userId)).toBe(player.id);
		// An ended ban is part of the player's record and goes with them.
		expect(await BanModel.countDocuments({ steamId: target.steamId })).toBe(1);
		expect(await BanModel.countDocuments({ steamId: player.steamId })).toBe(0);
	});

	test("writes one staff log line that names both accounts", async () => {
		await move();
		const lines = await ServerLogModel.find({
			target: `user:${player.id}`,
		}).lean();
		expect(lines).toHaveLength(1);
		expect(lines[0]?.message).toContain(player.steamId);
		expect(lines[0]?.message).toContain(target.steamId);
		expect(lines[0]?.message).toContain(REASON);
		expect(String(lines[0]?.actorId)).toBe(cast.root.id);
	});

	test("asked for again it answers with the first one and does nothing", async () => {
		const first = (await (await move()).json()) as AccountMoveResult;
		const res = await move();
		expect(res.status).toBe(200);
		const again = (await res.json()) as AccountMoveResult;
		expect(again.repeated).toBe(true);
		expect(again.move.id).toBe(first.move.id);
		expect(await steamIdOf(player)).toBe(target.steamId);
		expect(
			await ServerLogModel.countDocuments({ target: `user:${player.id}` })
		).toBe(1);
	});

	test("two requests at the same moment make one move", async () => {
		const both = await Promise.all([move(), move()]);
		expect(both.map((res) => res.status)).toEqual([200, 200]);
		expect(await AccountMoveModel.countDocuments({ userId: player.id })).toBe(
			1
		);
		expect(
			await ServerLogModel.countDocuments({ target: `user:${player.id}` })
		).toBe(1);
		expect(await steamIdOf(player)).toBe(target.steamId);
		expect(await steamIdOf(target)).toBe(player.steamId);
	});

	test("keeps the email address and the linked accounts", async () => {
		await addOtherSignIns();
		expect((await move()).status).toBe(200);
		expect(await otherLinksLeft()).toBe(1);
		const email = await EmailAddressModel.findOne({
			userId: player.id,
		}).lean();
		expect(email?.verifiedAt).toBeInstanceOf(Date);
	});

	test("removes them when staff ask for it, and says so in the log", async () => {
		await addOtherSignIns();
		expect((await move({ removeSignIns: true })).status).toBe(200);
		expect(await otherLinksLeft()).toBe(0);
		const email = await EmailAddressModel.findOne({
			userId: player.id,
		}).lean();
		expect(email?.verifiedAt).toBeNull();
		// The new Steam account is the way in that is left.
		expect(
			await AccountModel.countDocuments({
				accountId: target.steamId,
				userId: player.id,
			})
		).toBe(1);
		const line = await ServerLogModel.findOne({
			target: `user:${player.id}`,
		}).lean();
		expect(line?.message).toContain("removed the email address");
	});

	test("ends a sign-in that another request makes during the move", async () => {
		const token = randomUUID();
		const late = duringTheMove(() =>
			SessionModel.create({
				expiresAt: inDays(1),
				token,
				userId: player.id,
			})
		);
		expect((await move()).status).toBe(200);
		expect(late).toHaveBeenCalled();
		late.mockRestore();
		expect(await SessionModel.countDocuments({ token })).toBe(0);
	});

	test("needs the new SteamID64 typed a second time and a reason", async () => {
		expect((await move({ confirm: player.steamId })).status).toBe(400);
		expect((await move({ reason: "" })).status).toBe(400);
		await expectUntouched();
	});
});

describe("what refuses a move", () => {
	test("an active ban of the player", async () => {
		await ban(player);
		await expectRefused("blockers", { code: "banned", side: "from" });
	});

	test("an active ban of the new Steam account", async () => {
		await ban(target, inDays(1));
		await expectRefused("blockers", { code: "banned", side: "to" });
	});

	test("an open trade", async () => {
		await TradeOfferModel.create({
			partnerId: cast.member.id,
			senderId: player.id,
		});
		await expectRefused("blockers", { code: "trade-offers", side: "from" });
	});

	test("a trade that is opened during the move", async () => {
		const late = duringTheMove(() =>
			TradeOfferModel.create({
				partnerId: cast.member.id,
				senderId: player.id,
			})
		);
		const res = await move();
		late.mockRestore();
		expect(res.status).toBe(409);
		expect(await errorCode(res)).toBe("MOVE_CHANGED");
		await expectUntouched();
	});

	test("a new account with a staff role", async () => {
		await UserModel.updateOne({ _id: target.id }, { $set: { role: "mod" } });
		await expectRefused("blockers", { code: "staff-role", side: "to" });
	});

	test("a new account with a balance", async () => {
		await ProfileModel.updateOne(
			{ userId: target.id },
			{ $set: { credits: 1 } }
		);
		await expectRefused("clashes", { collection: "profiles", count: 1 });
	});

	test("a new account with an item, but not one with automatic medals only", async () => {
		const medalId = newId();
		await StoreItemModel.collection.insertOne({
			_id: medalId,
			medalKey: `move-test-${player.id}`,
			name: "Medal",
		});
		await giveItem(target, medalId);
		const shown = (await (await preview()).json()) as AccountMovePreview;
		expect(shown.ready).toBe(true);
		expect(shown.leftBehind).toContainEqual({
			capped: false,
			collection: "store_inventory",
			count: 1,
		});
		await giveItem(target);
		await expectRefused("clashes", { collection: "store_inventory", count: 1 });
	});

	test("a Steam account only seen on a game server", async () => {
		await AccountModel.deleteMany({ userId: target.id });
		expect(await errorCode(await preview())).toBe("TARGET_NOT_SIGNED_IN");
		expect(await errorCode(await move())).toBe("TARGET_NOT_SIGNED_IN");
		await expectUntouched();
	});

	test("a Steam account nobody signed in with, and the player's own", async () => {
		expect(await errorCode(await preview(cast.root, NOBODY))).toBe(
			"TARGET_NOT_SIGNED_IN"
		);
		expect(await errorCode(await preview(cast.root, player.steamId))).toBe(
			"SAME_ACCOUNT"
		);
	});
});

describe("the old account", () => {
	const signInWith = async (steamId: string) => {
		const { internalAdapter } = await auth.$context;
		const found = await internalAdapter.findUserByEmail(
			`${steamId}@steam.invalid`
		);
		await onSteamSignIn({
			isNewUser: false,
			steamId,
			summary: null,
			user: found?.user,
		} as Parameters<typeof onSteamSignIn>[0]);
		return await internalAdapter.createSession(String(found?.user.id));
	};

	test("is signed out and cannot sign in, the new one can", async () => {
		await move();
		const both = { userId: { $in: [player.id, target.id] } };
		expect(await SessionModel.countDocuments(both)).toBe(0);
		await expect(signInWith(player.steamId)).rejects.toMatchObject({
			body: { code: "ACCOUNT_MOVED" },
		});
		// Another way in (an email link) ends at the session.
		const { internalAdapter } = await auth.$context;
		await expect(internalAdapter.createSession(target.id)).rejects.toThrow();
		expect(await SessionModel.countDocuments(both)).toBe(0);

		const { userId } = await signInWith(target.steamId);
		expect(String(userId)).toBe(player.id);
	});

	test("stays locked: nobody can unban it or move it on", async () => {
		await move();
		const unban = await call("POST", `/api/admin/users/${target.id}/unban`, {
			body: { reason: "Please" },
			key: randomUUID(),
			user: cast.root,
		});
		expect(unban.status).toBe(409);
		expect(await errorCode(unban)).toBe("ACCOUNT_MOVED");
		const next = await makeUser("user");
		await linkSteam(next);
		const on = await call(
			"GET",
			`${pathOf(target)}/preview?to=${next.steamId}`,
			{ user: cast.root }
		);
		const shown = (await on.json()) as AccountMovePreview;
		expect(shown.ready).toBe(false);
		expect(shown.blockers.map((row) => row.code)).toContain("already-moved");
	});

	test("says on its staff page where the player went", async () => {
		await move();
		const page = async (user: TestUser) => {
			const res = await call("GET", `/api/admin/users/${user.id}`, {
				user: cast.root,
			});
			return ((await res.json()) as AdminUserDetail).accountMove;
		};
		expect(await page(target)).toMatchObject({
			locked: true,
			toSteamId: target.steamId,
			userId: player.id,
		});
		expect(await page(player)).toMatchObject({ locked: false });
	});
});
