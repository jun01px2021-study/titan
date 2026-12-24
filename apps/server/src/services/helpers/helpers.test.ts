// Helper levels (#178): who counts as a newcomer, that every different
// newcomer counts once, the guards against one person counting twice, and the
// staff list of candidates.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	BlockModel,
	GamePlaytimeDayModel,
	HelperThanksModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	RoleLevelModel,
	ServerConnectModel,
	SessionModel,
	UserModel,
} = await import("@hype/db");
const { DomainError } = await import("@hype/contracts/errors");
const { HELPER_RULES } = await import("@hype/contracts/helpers");
const { shownRoleLevelsOf } = await import("../titles/role-levels");
const { helperCandidates, helperThankers } = await import("./candidates");
const { helperCountOf } = await import("./counts");
const { NEWCOMER_REASONS } = await import("./newcomer");
const { helpersOverview, thankHelper } = await import("./thanks");

const DAY_MS = 86_400_000;
const HOUR = 3600;

const ago = (days: number) => new Date(Date.now() - days * DAY_MS);

let seq = 0;

async function makePlayer(role = "user") {
	seq += 1;
	const steamId = String(76_561_198_178_000_000n + BigInt(seq));
	const name = `Player ${seq}`;
	const id = new mongoose.Types.ObjectId();
	await UserModel.create({
		_id: id,
		email: `${steamId}@steam.invalid`,
		name,
		role,
		steamId,
	});
	await ProfileModel.collection.insertOne({ name, steamId, userId: id });
	return { id, name, steamId };
}
type Player = Awaited<ReturnType<typeof makePlayer>>;

/** Time on our servers `days` ago, `afk` of it idle. */
const played = (player: Player, days: number, total: number, afk = 0) =>
	GamePlaytimeDayModel.create({
		afk,
		day: ago(days).toISOString().slice(0, 10),
		expiresAt: new Date(Date.now() + 40 * DAY_MS),
		red: total,
		steamId: player.steamId,
		total,
	});

const signIn = (player: Player, ipAddress: string) => {
	seq += 1;
	return SessionModel.create({
		createdAt: ago(1),
		expiresAt: new Date(Date.now() + DAY_MS),
		ipAddress,
		token: `helpers-${seq}`,
		userId: player.id,
	});
};

/** A player who started two days ago and played for two hours. */
async function makeNewcomer(ipAddress?: string) {
	const player = await makePlayer();
	await played(player, 2, 2 * HOUR);
	if (ipAddress) {
		await signIn(player, ipAddress);
	}
	return player;
}

const thank = (newcomer: Player, helper: Player) =>
	thankHelper({ newcomer: newcomer.id, steamId: helper.steamId });

/** The error code of a refused thanks, null when it went through. */
async function refusal(newcomer: Player, helper: Player) {
	try {
		await thank(newcomer, helper);
		return null;
	} catch (error) {
		if (error instanceof DomainError) {
			return error.code;
		}
		throw error;
	}
}

/** Thanks as they were written before, from players without a profile. */
const thankedBefore = (helper: Player, count: number) =>
	HelperThanksModel.insertMany(
		Array.from({ length: count }, () => {
			const newcomerId = new mongoose.Types.ObjectId();
			return {
				createdAt: ago(3),
				helperId: helper.id,
				newcomerId,
				pair: [String(newcomerId), String(helper.id)].sort().join(":"),
			};
		})
	);

const setByHand = (player: Player, level: number) =>
	RoleLevelModel.create({
		level,
		reason: "Helps at the community nights",
		role: "helper",
		setAt: new Date(),
		setBy: new mongoose.Types.ObjectId(),
		userId: player.id,
	});

const ban = (player: Player) =>
	UserModel.updateOne({ _id: player.id }, { $set: { banned: true } });

const noticesOf = (player: Player) =>
	NotificationModel.find({ recipientId: player.id }).lean();

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
	await HelperThanksModel.init();
}, 60_000);

beforeEach(async () => {
	await Promise.all([
		HelperThanksModel.deleteMany({}),
		RoleLevelModel.deleteMany({}),
	]);
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("a newcomer thanks a helper", () => {
	test("the helper gets the level, on the profile and in one message", async () => {
		const helper = await makePlayer();
		const newcomer = await makeNewcomer();
		expect(await shownRoleLevelsOf(String(helper.id))).toEqual([]);
		await thank(newcomer, helper);
		expect(await shownRoleLevelsOf(String(helper.id))).toEqual([
			{ level: 1, role: "helper" },
		]);
		const [notice, ...more] = await noticesOf(helper);
		expect(more).toHaveLength(0);
		expect(notice?.message).toBe(
			`${newcomer.name} says you helped them as a newcomer. You are now Helper, Helper level 1.`
		);
		const mine = await helpersOverview(helper.id);
		expect(mine.mine).toEqual({ count: 1, level: 1 });
		const theirs = await helpersOverview(newcomer.id);
		expect(theirs.newcomer).toEqual({
			can: true,
			left: HELPER_RULES.maxThanks - 1,
			reason: null,
		});
		expect(theirs.thanks.map(({ player }) => player.steamId)).toEqual([
			helper.steamId,
		]);
	});

	test("every different newcomer counts, and the message says what is next", async () => {
		const helper = await makePlayer();
		for (const _ of [1, 2, 3]) {
			// biome-ignore lint/performance/noAwaitInLoops: one thanks after the other
			await thank(await makeNewcomer(), helper);
		}
		expect((await helpersOverview(helper.id)).mine).toEqual({
			count: 3,
			level: 2,
		});
		const texts = (await noticesOf(helper)).map((n) => n.message).join("\n");
		expect(texts).toContain("1 more newcomer to Guide.");
		expect(texts).toContain("You are now Guide, Helper level 2.");
	});

	test("an unknown player is not found", async () => {
		const newcomer = await makeNewcomer();
		const nobody = { ...newcomer, steamId: "76561198178999999" };
		expect(await refusal(newcomer, nobody)).toBe("PLAYER_NOT_FOUND");
	});
});

describe("who is a newcomer", () => {
	const reasonOf = async (player: Player) =>
		(await helpersOverview(player.id)).newcomer.reason;

	test("somebody who never played, or was idle most of the time, plays first", async () => {
		const helper = await makePlayer();
		const never = await makePlayer();
		expect(await reasonOf(never)).toBe(NEWCOMER_REASONS.play);
		const idle = await makePlayer();
		await played(idle, 1, 2 * HOUR, 2 * HOUR - 60);
		expect(await reasonOf(idle)).toBe(NEWCOMER_REASONS.play);
		expect(await refusal(idle, helper)).toBe("NOT_A_NEWCOMER");
	});

	test("the time of all days counts together", async () => {
		const player = await makePlayer();
		await played(player, 1, HOUR / 2);
		await played(player, 4, HOUR / 2);
		expect(await reasonOf(player)).toBeNull();
	});

	test("a first game before the window makes a regular", async () => {
		const helper = await makePlayer();
		const regular = await makeNewcomer();
		await played(regular, HELPER_RULES.newcomerDays + 2, HOUR);
		expect(await reasonOf(regular)).toBe(NEWCOMER_REASONS.old);
		expect(await refusal(regular, helper)).toBe("NOT_A_NEWCOMER");
	});

	test("so does an old join, and an account of the old site", async () => {
		const returned = await makeNewcomer();
		await ServerConnectModel.collection.insertOne({
			createdAt: ago(400),
			steamId: returned.steamId,
		});
		expect(await reasonOf(returned)).toBe(NEWCOMER_REASONS.old);
		const imported = await makeNewcomer();
		await ProfileModel.collection.updateOne(
			{ userId: imported.id },
			{ $set: { legacyId: 178 } }
		);
		expect(await reasonOf(imported)).toBe(NEWCOMER_REASONS.old);
	});
});

describe("one person never counts twice", () => {
	test("yourself: refused", async () => {
		const newcomer = await makeNewcomer();
		expect(await refusal(newcomer, newcomer)).toBe("SELF_THANKS");
		expect(await helperCountOf(newcomer.id)).toBe(0);
	});

	test("again: nothing changes and no second message, also at the same moment", async () => {
		const helper = await makePlayer();
		const newcomer = await makeNewcomer();
		await Promise.all([thank(newcomer, helper), thank(newcomer, helper)]);
		await thank(newcomer, helper);
		expect(await helperCountOf(helper.id)).toBe(1);
		expect(await noticesOf(helper)).toHaveLength(1);
	});

	test("each other: the one who was thanked cannot thank back", async () => {
		const first = await makeNewcomer();
		const second = await makeNewcomer();
		await thank(first, second);
		expect(await refusal(second, first)).toBe("THANKED_YOU");
		expect(await helperCountOf(first.id)).toBe(0);
		expect(await helperCountOf(second.id)).toBe(1);
	});

	test("a second account of the helper: refused", async () => {
		const helper = await makePlayer();
		await signIn(helper, "203.0.113.20");
		const second = await makeNewcomer("203.0.113.20");
		expect(await refusal(second, helper)).toBe("SHARED_CONNECTION");
		const other = await makeNewcomer("203.0.113.21");
		expect(await refusal(other, helper)).toBeNull();
	});

	test("two accounts of one newcomer: only the first counts", async () => {
		const helper = await makePlayer();
		const first = await makeNewcomer("203.0.113.30");
		const second = await makeNewcomer("203.0.113.30");
		expect(await refusal(first, helper)).toBeNull();
		expect(await refusal(second, helper)).toBe("SHARED_CONNECTION");
		expect(await helperCountOf(helper.id)).toBe(1);
		// They can still thank somebody the first account did not.
		expect(await refusal(second, await makePlayer())).toBeNull();
	});

	test("a newcomer has a limited number of thanks", async () => {
		const newcomer = await makeNewcomer();
		await HelperThanksModel.insertMany(
			Array.from({ length: HELPER_RULES.maxThanks }, () => {
				const helperId = new mongoose.Types.ObjectId();
				return {
					helperId,
					newcomerId: newcomer.id,
					pair: [String(newcomer.id), String(helperId)].sort().join(":"),
				};
			})
		);
		expect(await refusal(newcomer, await makePlayer())).toBe("THANKS_LIMIT");
		expect((await helpersOverview(newcomer.id)).newcomer).toEqual({
			can: false,
			left: 0,
			reason: NEWCOMER_REASONS.used,
		});
	});

	test("banned players and blocks: refused, and a banned newcomer stops counting", async () => {
		const helper = await makePlayer();
		const newcomer = await makeNewcomer();
		await thank(newcomer, helper);
		await ban(newcomer);
		expect(await helperCountOf(helper.id)).toBe(0);
		expect(await shownRoleLevelsOf(String(helper.id))).toEqual([]);
		expect(await refusal(newcomer, await makePlayer())).toBe("NOT_A_NEWCOMER");

		const banned = await makePlayer();
		await ban(banned);
		expect(await refusal(await makeNewcomer(), banned)).toBe("HELPER_BANNED");

		const blocked = await makeNewcomer();
		await BlockModel.create({ blockedId: blocked.id, blockerId: helper.id });
		expect(await refusal(blocked, helper)).toBe("BLOCKED");
	});
});

describe("the staff list of candidates", () => {
	const need = 25;

	test("the top levels only, most thanked first, without staff and banned players", async () => {
		const [most, enough, few, staff, banned] = await Promise.all([
			makePlayer(),
			makePlayer(),
			makePlayer(),
			makePlayer("mod"),
			makePlayer(),
		]);
		await Promise.all([
			thankedBefore(most, need + 2),
			thankedBefore(enough, need),
			thankedBefore(few, need - 1),
			thankedBefore(staff, need),
			thankedBefore(banned, need),
			ban(banned),
		]);
		const list = await helperCandidates();
		expect(list.minLevel).toBe(HELPER_RULES.candidateLevel);
		expect(
			list.items.map(({ byHand, count, level, user }) => ({
				byHand,
				count,
				id: user.id,
				level,
			}))
		).toEqual([
			{ byHand: false, count: need + 2, id: String(most.id), level: 4 },
			{ byHand: false, count: need, id: String(enough.id), level: 4 },
		]);
		// Being listed gives nothing.
		const after = await UserModel.findById(most.id).lean();
		expect(after?.role).toBe("user");
	});

	test("a level set by hand is listed and marked", async () => {
		const player = await makePlayer();
		await setByHand(player, 5);
		const { items } = await helperCandidates();
		expect(items).toMatchObject([
			{ byHand: true, count: 0, lastThanksAt: null, level: 5 },
		]);
		expect(items[0]?.user.steamId).toBe(player.steamId);
	});

	test("who thanked a player, a banned one marked", async () => {
		const helper = await makePlayer();
		const [first, second] = [await makeNewcomer(), await makeNewcomer()];
		await thank(first, helper);
		await thank(second, helper);
		await ban(first);
		const { items } = await helperThankers(String(helper.id));
		expect(items.map(({ banned, user }) => [user.name, banned])).toEqual([
			[second.name, false],
			[first.name, true],
		]);
	});
});
