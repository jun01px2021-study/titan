// "Interested" over HTTP (#1922): real app, real MongoDB, live server state as
// the plugin sends it. When it ends by joining or leaving a server:
// services/servers/interested/ends.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	INTERESTED_MAX,
	INTERESTED_MS,
	INTERESTED_NEEDED,
	INTERESTED_NOTICE,
	type InterestedJoin,
	type InterestedState,
} from "@hype/contracts/interested";

import {
	call,
	codeOf,
	makeUser,
	setupAppDatabase,
	type TestUser,
} from "../market/testing/posts-http";

const {
	ChallengeNowModel,
	GameServerModel,
	MapPoolModel,
	MapPoolServerModel,
	NotificationModel,
	ProfileModel,
	ServerInterestModel,
	ServerLiveModel,
	UserModel,
	mongoose,
} = await import("@hype/db");
const { clearCache } = await import("../../services/stats/cache");
const { setFlag } = await import("../../services/core/flags");
const { seedLive } = await import("../../services/servers/live-state/testing");

setupAppDatabase();

type ObjectId = InstanceType<typeof mongoose.Types.ObjectId>;

const MODE = "mode:dustbowl";
const MISSION = "mission:mvm_decoy/mvm_decoy_advanced2";
const SLOTS = 10;

beforeEach(async () => {
	clearCache();
	await Promise.all([
		ChallengeNowModel.deleteMany({}),
		GameServerModel.deleteMany({}),
		MapPoolModel.deleteMany({}),
		MapPoolServerModel.deleteMany({}),
		NotificationModel.deleteMany({}),
		ServerInterestModel.deleteMany({}),
		ServerLiveModel.deleteMany({}),
	]);
	await setFlag("challengeNow", true, new mongoose.Types.ObjectId());
});

/** What the server says now. */
async function live(
	id: ObjectId,
	{
		hostname = "[SG] Dustbowl #1",
		map = "cp_dustbowl",
		mission = "",
		steamIds = [] as string[],
	} = {}
) {
	await seedLive(id, {
		hostname,
		map,
		mission,
		playerList: steamIds.map((steamId, n) => ({
			class: 3,
			name: `P${n}`,
			score: 0,
			sessionTime: 60,
			steamId,
			team: 2,
		})),
		players: steamIds.length,
		slots: SLOTS,
	});
	clearCache();
}

let port = 28_515;
async function makeServer(
	now: Parameters<typeof live>[1] = {},
	tags: string[] = []
): Promise<ObjectId> {
	port += 1;
	const { _id } = await GameServerModel.create({
		address: `203.0.113.10:${port}`,
		tags,
	});
	await live(_id, now);
	return _id;
}

/** An MvM server that may play mvm_decoy, on another map now. */
async function makeMvmServer(): Promise<ObjectId> {
	const pool = await MapPoolModel.create({
		maps: [
			{ group: "", map: "mvm_coaltown" },
			{ group: "", map: "mvm_decoy" },
		],
		name: "MvM",
	});
	const id = await makeServer({ hostname: "MvM #1", map: "mvm_coaltown" }, [
		"mvm",
	]);
	await MapPoolServerModel.create({
		poolId: pool._id,
		readPoolId: pool._id,
		serverId: id,
	});
	clearCache();
	return id;
}

const makeUsers = (count: number) =>
	Promise.all(Array.from({ length: count }, () => makeUser()));
const strangers = (count: number, first: number) =>
	Array.from({ length: count }, (_, n) => `76561198900000${first + n}`);
const asUser = (user?: TestUser) => (user ? { user } : {});

async function answer<T>(res: Response): Promise<T> {
	expect(res.status).toBe(200);
	return (await res.json()) as T;
}
const post = (target: string, user?: TestUser) =>
	call("POST", "/servers/interested", { body: { target }, ...asUser(user) });
const press = async (target: string, user: TestUser) =>
	answer<InterestedState>(await post(target, user));
const pressAll = (target: string, users: readonly TestUser[]) =>
	Promise.all(users.map((user) => press(target, user)));
const leave = async (target: string, user: TestUser) =>
	answer<InterestedState>(
		await call("POST", "/servers/interested/leave", { body: { target }, user })
	);
const read = async (target: string, user?: TestUser) =>
	answer<InterestedState>(
		await call(
			"GET",
			`/servers/interested?target=${encodeURIComponent(target)}`,
			asUser(user)
		)
	);
const join = async (target: string, user: TestUser) =>
	answer<InterestedJoin>(
		await call(
			"GET",
			`/servers/interested/join?target=${encodeURIComponent(target)}`,
			{ user }
		)
	);

const noticesOf = (user: TestUser) =>
	NotificationModel.find({
		recipientId: user.id,
		type: INTERESTED_NOTICE,
	}).lean();
/** How many notices each of them has. */
const told = (users: readonly TestUser[]) =>
	Promise.all(users.map(async (user) => (await noticesOf(user)).length));

describe("who is interested", () => {
	test("anyone can read it, only a signed-in player without a ban presses", async () => {
		await makeServer();
		const [user, banned] = (await makeUsers(2)) as [TestUser, TestUser];
		expect(await read(MODE)).toMatchObject({
			available: true,
			count: 0,
			mine: false,
			people: [],
			title: "Dustbowl",
			until: null,
		});
		expect((await post(MODE)).status).toBe(401);
		await UserModel.updateOne({ _id: banned.id }, { $set: { banned: true } });
		expect((await post(MODE, banned)).status).toBe(403);
		expect((await post("mode:Not A Mode", user)).status).toBe(400);
		const none = await post("mode:nothing-like-it", user);
		expect(none.status).toBe(409);
		expect(await codeOf(none)).toBe("INTERESTED_UNAVAILABLE");
		expect((await read("mode:nothing-like-it")).available).toBe(false);
		expect(await ServerInterestModel.countDocuments()).toBe(0);
	});

	test("pressing twice at once counts once, and it can be switched off", async () => {
		await makeServer();
		const user = await makeUser();
		await pressAll(MODE, [user, user]);
		const state = await press(MODE, user);
		expect(state).toMatchObject({ count: 1, hidden: 0, mine: true });
		expect(state.people.map(({ steamId }) => steamId)).toEqual([user.steamId]);
		const left = new Date(state.until ?? 0).getTime() - Date.now();
		expect(left).toBeGreaterThan(INTERESTED_MS - 60_000);
		expect(left).toBeLessThanOrEqual(INTERESTED_MS);
		expect(await leave(MODE, user)).toMatchObject({
			count: 0,
			mine: false,
			until: null,
		});
	});

	test("a private profile is counted, never named", async () => {
		await makeServer();
		const [open, shy] = (await makeUsers(2)) as [TestUser, TestUser];
		await ProfileModel.updateOne(
			{ userId: shy.id },
			{ $set: { "settings.privateProfile": true } }
		);
		await pressAll(MODE, [open, shy]);
		const res = await call(
			"GET",
			`/servers/interested?target=${encodeURIComponent(MODE)}`,
			{ user: open }
		);
		const text = await res.text();
		expect(text).not.toContain(shy.steamId);
		const state = JSON.parse(text) as InterestedState;
		expect(state).toMatchObject({ count: 2, hidden: 1 });
		expect(state.people.map(({ steamId }) => steamId)).toEqual([open.steamId]);
	});

	test("it ends by itself after its time", async () => {
		await makeServer();
		const users = await makeUsers(INTERESTED_NEEDED);
		const last = users.at(-1) as TestUser;
		await pressAll(MODE, users.slice(0, -1));
		await ServerInterestModel.updateMany(
			{},
			{ $set: { expiresAt: new Date(Date.now() - 1000) } }
		);
		expect((await read(MODE)).count).toBe(0);
		// Ended interest does not help to fill a game either.
		expect((await press(MODE, last)).count).toBe(1);
		expect(await NotificationModel.countDocuments()).toBe(0);
	});

	test("not for a server the player is on, and not for everything at once", async () => {
		const [playing, eager] = (await makeUsers(2)) as [TestUser, TestUser];
		const id = await makeServer({ steamIds: [playing.steamId] });
		const on = await post(`server:${id}`, playing);
		expect(on.status).toBe(409);
		expect(await codeOf(on)).toBe("INTERESTED_PLAYING");

		await ServerInterestModel.create(
			Array.from({ length: INTERESTED_MAX }, (_, n) => ({
				createdAt: new Date(),
				expiresAt: new Date(Date.now() + INTERESTED_MS),
				steamId: eager.steamId,
				target: `mode:other-${n}`,
				userId: eager.id,
			}))
		);
		const more = await post(MODE, eager);
		expect(more.status).toBe(409);
		expect(await codeOf(more)).toBe("INTERESTED_TOO_MANY");
		await leave("mode:other-0", eager);
		expect((await press(MODE, eager)).mine).toBe(true);
	});
});

describe("the notice", () => {
	test("goes to all of them when enough are interested, not before", async () => {
		const id = await makeServer();
		const target = `server:${id}`;
		const users = await makeUsers(INTERESTED_NEEDED);
		await pressAll(target, users.slice(0, -1));
		expect(await told(users)).toEqual(users.map(() => 0));
		const { title } = await press(target, users.at(-1) as TestUser);
		expect(await told(users)).toEqual(users.map(() => 1));
		const [notice] = await noticesOf(users[0] as TestUser);
		expect(notice?.title).toBe(`Enough players for ${title}`);
		expect(notice?.payload).toMatchObject({
			href: `/servers/${id}?join=${encodeURIComponent(target)}`,
			target,
		});
	});

	test("is sent once when the last ones press at the same moment", async () => {
		await makeServer();
		const users = await makeUsers(INTERESTED_NEEDED + 1);
		await pressAll(MODE, users.slice(0, INTERESTED_NEEDED - 1));
		await pressAll(MODE, users.slice(INTERESTED_NEEDED - 1));
		expect(await told(users)).toEqual(users.map(() => 1));
	});

	test("who comes later gets one of their own, the others no second", async () => {
		await makeServer();
		const users = await makeUsers(INTERESTED_NEEDED + 1);
		const late = users.at(-1) as TestUser;
		await pressAll(MODE, users.slice(0, -1));
		await press(MODE, late);
		await press(MODE, late);
		expect(await told(users)).toEqual(users.map(() => 1));
	});
});

describe("where Join goes", () => {
	test("needs a sign-in", async () => {
		const res = await call(
			"GET",
			`/servers/interested/join?target=${encodeURIComponent(MODE)}`
		);
		expect(res.status).toBe(401);
	});

	test("everybody goes to the fullest server with a free place", async () => {
		const [one, two] = (await makeUsers(2)) as [TestUser, TestUser];
		await makeServer();
		const busy = await makeServer({
			hostname: "[SG] Dustbowl #2",
			steamIds: strangers(3, 100),
		});
		const packed = await makeServer({
			hostname: "[SG] Dustbowl #3",
			steamIds: strangers(SLOTS, 200),
		});
		const answers = await Promise.all([join(MODE, one), join(MODE, two)]);
		expect(answers[0]).toMatchObject({ state: "ready", title: "Dustbowl" });
		expect(answers[1]).toEqual(answers[0] as InterestedJoin);
		const server = await GameServerModel.findById(busy).lean();
		expect(answers[0]?.connectUrl).toContain(server?.address ?? "no address");

		expect((await join(`server:${packed}`, one)).state).toBe("full");
		await live(busy, { steamIds: [one.steamId] });
		expect((await join(MODE, one)).state).toBe("none");
		expect((await join("mode:gone", one)).state).toBe("none");
	});

	test("a mission no server runs is started once, then all go there", async () => {
		const id = await makeMvmServer();
		const [first, second] = (await makeUsers(2)) as [TestUser, TestUser];
		const states = await pressAll(MISSION, [first, second]);
		expect(states[0]?.available).toBe(true);
		expect((await join(MISSION, first)).state).toBe("start");

		const asked = await call("POST", "/servers/challenge", {
			body: {
				target: {
					kind: "mission",
					map: "mvm_decoy",
					mission: "mvm_decoy_advanced2",
				},
				title: "Disk Deletion",
			},
			user: first,
		});
		expect(asked.status).toBe(200);
		expect((await join(MISSION, second)).state).toBe("starting");

		await live(id, {
			hostname: "MvM #1",
			map: "mvm_decoy",
			mission: "advanced2",
		});
		expect((await join(MISSION, second)).state).toBe("ready");
	});

	test("with Challenge now switched off a mission is not started", async () => {
		await makeMvmServer();
		const user = await makeUser();
		await setFlag("challengeNow", false, new mongoose.Types.ObjectId());
		clearCache();
		expect((await join(MISSION, user)).state).toBe("none");
	});
});
