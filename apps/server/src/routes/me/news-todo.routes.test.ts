// HTTP checks of what waits for a player on /api/me/news (#1869): the daily
// and weekly rewards, guild invites, join requests and last week's results.
// Each stays marked until it is done, whatever was opened in between. And the
// votes a player can still answer.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { createHmac } from "node:crypto";

import { WEEK_MS, weekStart } from "@hype/contracts/guilds-week";
import { NEWS_PATH, type NewsSection } from "@hype/contracts/whats-new";
import { newsSchema } from "@hype/contracts/whats-new-schema";
import { WEEKLY_REWARD_TIERS } from "@hype/game-contract";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	BalanceSuggestionModel,
	BalanceVoteModel,
	GamePlaytimeDayModel,
	GuildContractWeekModel,
	GuildMemberModel,
	GuildPendingModel,
	MarketBuyOrderModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	SectionSeenModel,
	SessionModel,
	TradePostModel,
	UserModel,
	VoteModel,
	VoteResultModel,
	WorkshopSubmissionModel,
} = await import("@hype/db");
const { createApp } = await import("../../app");
const { auth } = await import("../../services");
const { ENV } = await import("../../env.server");
const { addPageComment } = await import("../../services/social/page-comments");
const { clearCache } = await import("../../services/stats/cache");

const app = createApp();
const ORIGIN = new URL(ENV.BETTER_AUTH_URL).origin;
const HOUR = 3_600_000;

interface Device {
	cookie: string;
}
interface TestUser extends Device {
	id: string;
	steamId: string;
}

async function login(userId: string): Promise<Device> {
	const ctx = await auth.$context;
	const session = await ctx.internalAdapter.createSession(userId);
	const signature = createHmac("sha256", ENV.BETTER_AUTH_SECRET)
		.update(session.token)
		.digest("base64");
	return {
		cookie: `hype.session_token=${encodeURIComponent(`${session.token}.${signature}`)}`,
	};
}

let seq = 0;
async function makeUser(): Promise<TestUser> {
	seq += 1;
	const steamId = String(76_561_198_350_000_000n + BigInt(seq));
	const ctx = await auth.$context;
	const user = await ctx.internalAdapter.createUser(
		{
			email: `${steamId}@steam.invalid`,
			emailVerified: false,
			name: `todo-${seq}`,
			steamId,
		},
		{ method: "admin" }
	);
	await ProfileModel.create({
		name: `todo-${seq}`,
		steamId,
		userId: new mongoose.Types.ObjectId(user.id),
	});
	return { id: user.id, steamId, ...(await login(user.id)) };
}

const call = (method: string, path: string, as?: Device, body?: unknown) =>
	app.request(path, {
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
		headers: {
			"content-type": "application/json",
			"idempotency-key": crypto.randomUUID(),
			origin: ORIGIN,
			...(as ? { cookie: as.cookie } : {}),
		},
		method,
	});

/** The news as a request a minute later reads it: the lists are read again. */
async function read(as: Device) {
	clearCache("whats-new:");
	const res = await call("GET", NEWS_PATH, as);
	expect(res.status).toBe(200);
	return newsSchema.parse(await res.json());
}

const section = async (as: Device, id: NewsSection) =>
	(await read(as)).sections.find((one) => one.id === id);

const see = (as: Device, id: NewsSection, at: string) =>
	call("PUT", `${NEWS_PATH}/seen`, as, { at, section: id });

/** The same player, `hours` after they signed up. */
async function aged(user: TestUser, hours: number): Promise<TestUser> {
	await UserModel.collection.updateOne(
		{ _id: new mongoose.Types.ObjectId(user.id) },
		{ $set: { createdAt: new Date(Date.now() - hours * HOUR) } }
	);
	return { ...user, ...(await login(user.id)) };
}

const idOf = (user: TestUser) => new mongoose.Types.ObjectId(user.id);

const join = (
	user: TestUser,
	guildId: InstanceType<typeof mongoose.Types.ObjectId>,
	rank: "member" | "officer"
) =>
	GuildMemberModel.create({
		guildId,
		joinedAt: new Date(Date.now() - 30 * 24 * HOUR),
		rank,
		steamId: user.steamId,
		userId: idOf(user),
	});

const pend = (
	user: TestUser,
	guildId: InstanceType<typeof mongoose.Types.ObjectId>,
	kind: "invite" | "request",
	expiresAt = new Date(Date.now() + HOUR)
) =>
	GuildPendingModel.create({
		expiresAt,
		guildId,
		kind,
		steamId: user.steamId,
		userId: idOf(user),
	});

beforeAll(async () => {
	await resetTestDatabase();
	await Promise.all([
		UserModel.init(),
		ProfileModel.init(),
		SessionModel.init(),
		SectionSeenModel.init(),
	]);
}, 60_000);

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("the daily rewards", () => {
	test("are no news on the first day of an account", async () => {
		const user = await makeUser();
		expect(await section(user, "dailies")).toBeUndefined();
	});

	test("wait until claimed, also after the page was opened", async () => {
		const user = await aged(await makeUser(), 25);
		const news = await section(user, "dailies");
		expect(news).toMatchObject({
			claim: true,
			count: 0,
			todo: [{ id: "visit", kind: "daily-reward" }],
		});
		await see(user, "dailies", new Date().toISOString());
		expect((await section(user, "dailies"))?.claim).toBe(true);

		const res = await call(
			"POST",
			"/api/progression/dailies/visit/claim",
			user,
			{}
		);
		expect(res.status).toBe(200);
		expect(await section(user, "dailies")).toBeUndefined();
	});

	test("include a weekly tier the hours reached, once", async () => {
		const user = await aged(await makeUser(), 25);
		const [first] = WEEKLY_REWARD_TIERS;
		await ProfileModel.updateOne(
			{ userId: idOf(user) },
			{ $set: { "daily.visit": new Date() } }
		);
		const seconds = first.hours * 3600;
		await GamePlaytimeDayModel.create({
			day: new Date().toISOString().slice(0, 10),
			expiresAt: new Date(Date.now() + 24 * HOUR),
			red: seconds,
			steamId: user.steamId,
			total: seconds,
		});
		expect((await section(user, "dailies"))?.todo).toEqual([
			{ id: first.key, kind: "weekly-reward" },
		]);
		await ProfileModel.updateOne(
			{ userId: idOf(user) },
			{ $set: { [`weekly.${first.flag}`]: 1 } }
		);
		expect(await section(user, "dailies")).toBeUndefined();
	});
});

describe("guilds", () => {
	test("an invite waits until it is answered or lapses", async () => {
		const user = await makeUser();
		const guildId = new mongoose.Types.ObjectId();
		const invite = await pend(user, guildId, "invite");
		await pend(
			user,
			new mongoose.Types.ObjectId(),
			"invite",
			new Date(Date.now() - HOUR)
		);
		expect(await section(user, "guilds")).toMatchObject({
			claim: true,
			todo: [{ id: String(invite._id), kind: "guild-invite" }],
		});
		await GuildPendingModel.deleteOne({ _id: invite._id });
		expect(await section(user, "guilds")).toBeUndefined();
	});

	test("a join request waits for officers, not for members", async () => {
		const [officer, member, asking] = [
			await makeUser(),
			await makeUser(),
			await makeUser(),
		];
		const guildId = new mongoose.Types.ObjectId();
		await join(officer, guildId, "officer");
		await join(member, guildId, "member");
		const request = await pend(asking, guildId, "request");
		expect((await section(officer, "guilds"))?.todo).toEqual([
			{ id: String(request._id), kind: "guild-request" },
		]);
		expect(await section(member, "guilds")).toBeUndefined();
		// Your own request waits for them, not for you.
		expect(await section(asking, "guilds")).toBeUndefined();
	});

	test("last week's results are new until they are seen", async () => {
		const user = await aged(await makeUser(), 25);
		const guildId = new mongoose.Types.ObjectId();
		await join(user, guildId, "member");
		await GuildContractWeekModel.create({
			closedAt: new Date(Date.now() - 1000),
			guildId,
			members: 1,
			weekStart: new Date(weekStart(Date.now()) - WEEK_MS),
		});
		const news = await section(user, "guilds");
		expect(news).toMatchObject({ claim: false, count: 1 });
		expect(news?.todo).toBeUndefined();
		await see(user, "guilds", news?.at ?? "");
		expect(await section(user, "guilds")).toBeUndefined();
	});
});

describe("your trades", () => {
	const post = (user: TestUser, code: string, hours: number, extra = {}) =>
		TradePostModel.create({
			code,
			expiresAt: new Date(Date.now() + hours * HOUR),
			steamId: user.steamId,
			userId: idOf(user),
			...extra,
		});

	test("a trade post waits for a bump in its last two days", async () => {
		const user = await makeUser();
		const ending = await post(user, "ending", 24);
		await post(user, "fresh", 13 * 24);
		await post(user, "closed", 24, { status: "closed" });
		expect(await section(user, "outpost")).toMatchObject({
			claim: true,
			count: 0,
			todo: [{ id: String(ending._id), kind: "post-ending" }],
		});
		await TradePostModel.updateOne(
			{ _id: ending._id },
			{ $set: { expiresAt: new Date(Date.now() + 14 * 24 * HOUR) } }
		);
		expect(await section(user, "outpost")).toBeUndefined();
	});

	test("a buy order that ran out is new until it is seen", async () => {
		const user = await aged(await makeUser(), 25);
		const order = (status: "cancelled" | "expired" | "filled") =>
			MarketBuyOrderModel.create({
				closedAt: new Date(Date.now() - 1000),
				expiresAt: new Date(Date.now() - 1000),
				itemId: new mongoose.Types.ObjectId(),
				price: 100,
				quantity: 1,
				remaining: status === "filled" ? 0 : 1,
				status,
				userId: idOf(user),
			});
		const expired = await order("expired");
		await order("cancelled");
		await order("filled");
		const news = await section(user, "orders");
		expect(news).toMatchObject({ claim: false, ids: [String(expired._id)] });
		await see(user, "orders", news?.at ?? "");
		expect(await section(user, "orders")).toBeUndefined();
	});
});

describe("the Workshop", () => {
	const submit = (user: TestUser, extra = {}) =>
		WorkshopSubmissionModel.create({
			steamId: user.steamId,
			title: "A hat",
			userId: idOf(user),
			...extra,
		});

	test("a submission with an answer and a comment is new once", async () => {
		const [me, you] = [await makeUser(), await makeUser()];
		const answered = await submit(me);
		await submit(me);
		const removed = await submit(me, { deleted: true });
		await NotificationModel.create(
			[answered, removed].map(({ _id }) => ({
				payload: { workshopId: String(_id) },
				recipientId: idOf(me),
				type: "workshop.accepted",
			}))
		);
		const comment = (author: TestUser) =>
			addPageComment(
				{ ...author, name: "maker", role: "user" },
				"workshop",
				String(answered._id),
				"Nice hat"
			);
		await comment(me);
		await comment(you);
		const news = await section(me, "workshop");
		expect(news).toMatchObject({ claim: false, ids: [String(answered._id)] });
		expect(await section(you, "workshop")).toBeUndefined();
		await see(me, "workshop", news?.at ?? "");
		expect(await section(me, "workshop")).toBeUndefined();
	});

	test("a mission sent back waits until it is sent in again", async () => {
		const user = await makeUser();
		const mission = await submit(user, { result: "changes" });
		expect(await section(user, "workshop")).toMatchObject({
			claim: true,
			count: 0,
			todo: [{ id: String(mission._id), kind: "mission-changes" }],
		});
		await WorkshopSubmissionModel.updateOne(
			{ _id: mission._id },
			{ $set: { result: "pending" } }
		);
		expect(await section(user, "workshop")).toBeUndefined();
	});

	test("an open vote is new to who can still answer it", async () => {
		const [me, asker] = [await makeUser(), await makeUser()];
		const ask = (extra = {}) =>
			VoteModel.create({
				steamId: asker.steamId,
				title: "Which map?",
				userId: idOf(asker),
				...extra,
			});
		const open = await ask();
		await ask({ endsAt: new Date(Date.now() - 1000) });
		await ask({ result: "closed_mod" });
		expect((await section(me, "votes"))?.ids).toEqual([String(open._id)]);
		expect(await section(asker, "votes")).toBeUndefined();
		await VoteResultModel.create({
			optionId: new mongoose.Types.ObjectId(),
			userId: idOf(me),
			voteId: open._id,
		});
		expect(await section(me, "votes")).toBeUndefined();
	});

	test("an open weapon vote is new to who has not voted on it", async () => {
		const [me, author] = [await makeUser(), await makeUser()];
		const propose = (openKey: string, extra = {}) =>
			BalanceSuggestionModel.create({
				closesAt: new Date(Date.now() + HOUR),
				list: "x1000",
				openKey,
				userId: idOf(author),
				weaponId: "tf_weapon_bat",
				...extra,
			});
		const open = await propose("a");
		await propose("b", { closesAt: new Date(Date.now() - 1000) });
		await propose("c", { status: "passed" });
		expect((await section(me, "weapon-votes"))?.ids).toEqual([
			`x1000:${open._id}`,
		]);
		expect(await section(author, "weapon-votes")).toBeUndefined();
		await BalanceVoteModel.create({
			suggestionId: open._id,
			up: true,
			userId: idOf(me),
		});
		expect(await section(me, "weapon-votes")).toBeUndefined();
	});
});
