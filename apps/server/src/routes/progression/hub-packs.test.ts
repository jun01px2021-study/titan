// Challenge packs on the contracts hub over HTTP: the Smissmas season pack is
// made once and only in season, a live pack runs without being started, the
// start and drop routes (kept for the game and staff) keep progress, and a
// finished pack is paid out. Each card carries its art, its steps in order
// and what unlocks it. Abuse cases: a second start, an unknown, ended or
// code-only pack, a visitor.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";

import { HubPackResultSchema } from "@hype/contracts/contracts-hub";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeRequirementModel,
	ChallengeSetModel,
	LawModuleModel,
	mongoose,
	UserChallengeModel,
} from "@hype/db";

import { player } from "../../testing/contracts-hub-fixtures";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { hubHarness } from "../../testing/hub-harness";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const { card, codeOf, hubOf, send } = await hubHarness();
const { ensureSeasonPack, SMISSMAS_2026 } = await import(
	"../../services/challenges/season-pack"
);
const { ensureSiteItems } = await import("../../services/inventory/site-items");

setDefaultTimeout(60_000);

const DAY = 86_400_000;

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("challenge packs", () => {
	/** The Smissmas pack, its season moved around today. */
	const pack = (from: number, until: number) => ({
		...SMISSMAS_2026,
		expiresAt: new Date(Date.now() + until),
		unlockAt: new Date(Date.now() + from),
	});
	const seedLaw = async () => {
		await ensureSiteItems();
		await LawModuleModel.insertMany(
			["kill", "heal", "play_time", "win_round", "assist"].map((code) => ({
				code,
				description: `Counts ${code}`,
			}))
		);
	};

	test("the season pack is made once, only in season, only with its modules", async () => {
		expect(await ensureSeasonPack(pack(-DAY, 30 * DAY))).toMatchObject({
			missing: ["kill", "heal", "play_time", "win_round", "assist"],
			reason: "missing-modules",
		});
		await seedLaw();
		expect(await ensureSeasonPack(pack(-DAY, -1000))).toMatchObject({
			created: false,
			reason: "ended",
		});
		const made = await ensureSeasonPack(pack(-DAY, 30 * DAY));
		expect(made.created).toBe(true);
		expect(await ensureSeasonPack(pack(-DAY, 30 * DAY))).toMatchObject({
			created: false,
			reason: "exists",
		});
		const set = await ChallengeSetModel.findOne({
			seasonKey: "smissmas-2026",
		}).lean();
		expect(set).toMatchObject({
			code: "",
			enabled: true,
			name: "Smissmas 2026",
			plusMonths: 12,
			rewardRequirement: 0,
		});
		expect(await ChallengeModel.countDocuments({ setId: set?._id })).toBe(5);
	});

	test("a pack is a card: running unstarted, start, drop (progress kept), resume, finish", async () => {
		await seedLaw();
		const made = await ensureSeasonPack(pack(-DAY, 30 * DAY));
		const id = made.created ? made.setId : "";
		const me = await player();

		// Visitors see the job board only.
		const visitor = await hubOf(await send("GET", "/hub", null));
		expect(visitor.contracts.some((c) => c.kind === "challenge")).toBe(false);

		let hub = await hubOf(await send("GET", "/hub", me.userId));
		let pack1 = card(hub.contracts, id);
		// Live packs start on their own: no offer, nothing to start or drop.
		expect(pack1).toMatchObject({
			dropFeeCents: null,
			kind: "challenge",
			name: "Smissmas 2026",
			offerEndsAt: null,
			pack: {
				after: [],
				// The bonus stands apart: a year of Titan+ and the hat for all five.
				bonus: {
					completed: 0,
					rewards: expect.arrayContaining([
						{ amount: 12, kind: "plus" },
						expect.objectContaining({
							item: expect.objectContaining({ name: "Santa Hat 2026" }),
						}),
					]),
					target: 5,
				},
				event: false,
				// Five named challenges, no numbers: a set, not a sequence.
				ordered: false,
			},
			status: "active",
		});
		expect(pack1?.deadline).not.toBeNull();
		expect(pack1?.tasks).toHaveLength(5);
		expect(pack1?.pack?.steps.map((s) => s.taskId)).toEqual(
			pack1?.tasks.map((t) => t.id) ?? []
		);
		expect(pack1?.tasks.map((t) => t.rule.module).sort()).toEqual([
			"assist",
			"heal",
			"kill",
			"play_time",
			"win_round",
		]);
		expect(pack1?.rewards).toContainEqual({ amount: 12, kind: "plus" });

		let res = await send("POST", `/hub/challenges/${id}/start`, me.userId);
		expect(res.status).toBe(200);
		let out = HubPackResultSchema.parse(await res.json());
		expect(out.status).toBe("accepted");
		pack1 = card(out.hub.contracts, id);
		expect(pack1?.status).toBe("active");
		expect(pack1?.dropFeeCents).toBeNull();
		expect(pack1?.deadline).not.toBeNull();
		expect(
			await UserChallengeModel.countDocuments({ setId: id, userId: me.userId })
		).toBe(5);

		res = await send("POST", `/hub/challenges/${id}/start`, me.userId);
		expect(res.status).toBe(409);
		expect(await codeOf(res)).toBe("ALREADY_ACCEPTED");

		// Some progress, then a drop: the progress stays.
		await UserChallengeModel.updateMany(
			{ setId: id, userId: me.userId },
			{ $set: { progress: 3 } }
		);
		res = await send("POST", `/hub/challenges/${id}/drop`, me.userId);
		expect(res.status).toBe(200);
		out = HubPackResultSchema.parse(await res.json());
		expect(out.status).toBe("disabled");
		expect(card(out.hub.contracts, id)?.status).toBe("active");
		res = await send("POST", `/hub/challenges/${id}/start`, me.userId);
		out = HubPackResultSchema.parse(await res.json());
		expect(out.status).toBe("reenabled");
		expect(card(out.hub.contracts, id)?.tasks.map((t) => t.progress)).toEqual([
			3, 3, 3, 3, 3,
		]);

		// Finished in game: paid out, with the time it finished.
		const at = new Date(Date.now() - 60_000);
		await UserChallengeModel.updateMany(
			{ setId: id, userId: me.userId },
			{ $set: { completedAt: at, status: "completed" } }
		);
		hub = await hubOf(await send("GET", "/hub", me.userId));
		expect(card(hub.contracts, id)).toMatchObject({
			claimedAt: at.toISOString(),
			status: "rewarded",
		});
		res = await send("POST", `/hub/challenges/${id}/drop`, me.userId);
		expect(await codeOf(res)).toBe("ALREADY_COMPLETED");
	});

	test("unknown, ended and code-only packs cannot be started", async () => {
		await seedLaw();
		const made = await ensureSeasonPack(pack(-DAY, 30 * DAY));
		const id = made.created ? made.setId : "";
		const me = await player();
		let res = await send(
			"POST",
			`/hub/challenges/${new mongoose.Types.ObjectId()}/start`,
			me.userId
		);
		expect(res.status).toBe(404);
		expect(await codeOf(res)).toBe("SET_UNAVAILABLE");
		res = await send("POST", `/hub/challenges/${id}/drop`, me.userId);
		expect(await codeOf(res)).toBe("NOT_ACCEPTED");
		expect(
			(await send("POST", `/hub/challenges/${id}/start`, null)).status
		).toBe(401);

		await ChallengeSetModel.updateOne({ _id: id }, { $set: { code: "ELF" } });
		let hub = await hubOf(await send("GET", "/hub", me.userId));
		expect(card(hub.contracts, id)).toBeUndefined();
		res = await send("POST", `/hub/challenges/${id}/start`, me.userId);
		expect(await codeOf(res)).toBe("SET_UNAVAILABLE");

		await ChallengeSetModel.updateOne(
			{ _id: id },
			{ $set: { code: "", expiresAt: new Date(Date.now() - 1000) } }
		);
		hub = await hubOf(await send("GET", "/hub", me.userId));
		expect(card(hub.contracts, id)).toBeUndefined();
		res = await send("POST", `/hub/challenges/${id}/start`, me.userId);
		expect(await codeOf(res)).toBe("SET_UNAVAILABLE");
	});

	test("a pack shows its art, its steps in order and what unlocks it", async () => {
		const me = await player();
		const now = Date.now();
		const group = await ChallengeCategoryModel.create({
			banner: "assets/images/challenges/saxton_hale.png",
			enabled: true,
			name: "Mann Co. World Tour",
		});
		const makeSet = (name: string) =>
			ChallengeSetModel.create({
				categoryId: group._id,
				description: "",
				enabled: true,
				expiresAt: new Date(now + 30 * DAY),
				name,
				rewardRequirement: 0,
				unlockAt: new Date(now - DAY),
			});
		const part1 = await makeSet("Part 1");
		const part2 = await makeSet("Part 2");
		await ChallengeRequirementModel.create({
			requiredSetId: part1._id,
			setId: part2._id,
		});
		const step = (
			setId: unknown,
			name: string,
			unlockAt: Date | null = new Date(now - DAY)
		) => ({
			description: "on mvm_skullcove_ultimate",
			map: "mvm_skullcove_ultimate",
			name,
			points: 1,
			setId,
			unlockAt,
		});
		const [first] = await ChallengeModel.insertMany([
			step(part1._id, "Complete Wave 1"),
		]);
		const soon = new Date(now + 3 * DAY);
		await ChallengeModel.insertMany([
			step(part2._id, "Complete Wave 10"),
			step(part2._id, "Complete Wave 2"),
			step(part2._id, "Complete Wave 1"),
			step(part2._id, "Bonus wave", soon),
			step(part2._id, "Never", null),
		]);

		let hub = await hubOf(await send("GET", "/hub", me.userId));
		expect(card(hub.contracts, String(part1._id))).toMatchObject({
			pack: {
				after: [],
				group: "Mann Co. World Tour",
				image: "/assets/images/challenges/saxton_hale.png",
			},
			status: "active",
		});
		let locked = card(hub.contracts, String(part2._id));
		expect(locked).toMatchObject({
			lockedReason: "Finish Part 1 first",
			pack: { after: [{ done: false, name: "Part 1" }] },
			status: "locked",
		});
		expect(locked?.tasks.map((t) => t.label)).toEqual([
			"Complete Wave 1",
			"Complete Wave 2",
			"Complete Wave 10",
		]);
		// A dated step shows what it will ask before it opens; one with no
		// date stays out. A step that opens later makes the pack a sequence.
		expect(locked?.pack?.ordered).toBe(true);
		expect(locked?.pack?.steps).toEqual([
			...(locked?.tasks ?? []).map((t) => ({
				detail: "on mvm_skullcove_ultimate",
				name: t.label,
				preview: null,
				rewards: [],
				taskId: t.id,
				unlockAt: null,
			})),
			{
				detail: "on mvm_skullcove_ultimate",
				name: "Bonus wave",
				preview: { goal: 1, rule: expect.any(Object) },
				rewards: [],
				taskId: null,
				unlockAt: soon.toISOString(),
			},
		]);

		// Part 1 finished in game: Part 2 opens and says it is done.
		await UserChallengeModel.create({
			challengeId: first?._id,
			completedAt: new Date(),
			progress: 1,
			setId: part1._id,
			status: "completed",
			steamId: me.steamId,
			userId: me.userId,
		});
		hub = await hubOf(await send("GET", "/hub", me.userId));
		locked = card(hub.contracts, String(part2._id));
		expect(locked).toMatchObject({
			lockedReason: null,
			pack: { after: [{ done: true, name: "Part 1" }] },
			status: "active",
		});
	});
});
