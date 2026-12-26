// Editing a campaign contract in the admin (titantf/titan#2089).
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import type { FactorySetDetail } from "@hype/contracts/challenge-factory";
import {
	ChallengeModel,
	ChallengeRewardModel,
	ChallengeSetModel,
	LawModuleModel,
	mongoose,
	StoreItemModel,
	UserChallengeModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { createChallenge } from "./factory";
import {
	challengeSetDetail,
	type EditSetInput,
	saveChallengeSet,
} from "./factory-edit";

setDefaultTimeout(60_000);

type Id = mongoose.Types.ObjectId;

const root = {
	isRoot: true,
	steamId: null,
	userId: new mongoose.Types.ObjectId(),
};
const mod = { ...root, isRoot: false, userId: new mongoose.Types.ObjectId() };

let kill: Id;
let wave: Id;
let gems: Id;
let trail: Id;
let giftCard: Id;

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await Promise.all(
		Object.values(mongoose.models).map((m) => m.createCollection())
	);
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

beforeEach(async () => {
	await Promise.all(
		// Through the driver: an append-only model refuses a Mongoose deleteMany.
		Object.values(mongoose.models).map((m) => m.collection.deleteMany({}))
	);
	const modules = await LawModuleModel.insertMany([
		{ code: "kill" },
		{ code: "play_wave" },
	]);
	kill = modules[0]?._id as Id;
	wave = modules[1]?._id as Id;
	const items = await StoreItemModel.insertMany([
		{ legacyId: 2303, name: "Gems", quality: "Mythic", type: "Display" },
		{ legacyId: 1, name: "Trail: Test", quality: "Rare", type: "Trail" },
		{
			function: "Item_GiftCard",
			legacyId: 2,
			name: "Gift Card",
			quality: "Rare",
			type: "Consumable",
		},
	]);
	gems = items[0]?._id as Id;
	trail = items[1]?._id as Id;
	giftCard = items[2]?._id as Id;
});

/** Two steps, "One" and "Two", each paying 10 gems. */
async function seed(fields: Record<string, unknown> = {}) {
	const set = await ChallengeSetModel.create({
		categoryId: new mongoose.Types.ObjectId(),
		enabled: true,
		name: "Pack",
		rewardRequirement: -1,
		...fields,
	});
	const steps = await ChallengeModel.insertMany(
		["One", "Two"].map((name) => ({
			lawModuleId: kill,
			name,
			parameters: "scout!SELF",
			points: 5,
			setId: set._id,
		}))
	);
	await ChallengeRewardModel.insertMany(
		steps.map((step) => ({
			challengeId: step._id,
			itemId: gems,
			quantity: 10,
		}))
	);
	return String(set._id);
}

/** The form as it opens: saved like this, nothing changes. */
const formOf = (detail: FactorySetDetail): EditSetInput => ({
	description: detail.description,
	name: detail.name,
	newPlayersOnly: detail.newPlayersOnly,
	rewardRequirement: detail.rewardRequirement,
	rewards: detail.rewards,
	steps: detail.steps.map((step) => ({
		description: step.description,
		goal: null,
		id: step.id,
		name: step.name,
		opensAfterHours: step.opensAfterHours,
		points: step.goals.map((goal) => goal.points),
		rewards: step.rewards.map(({ itemId, quantity }) => ({ itemId, quantity })),
	})),
	version: detail.version,
});

const player = (
	challengeId: string,
	setId: string,
	status: "active" | "completed"
) =>
	UserChallengeModel.create({
		challengeId,
		progress: 4,
		setId,
		status,
		steamId: "76561198000000001",
		userId: new mongoose.Types.ObjectId(),
	});

describe("saving", () => {
	test("text, order, amounts, opening hours and rewards", async () => {
		const id = await seed();
		const form = formOf(await challengeSetDetail(root, id));
		const [one, two] = form.steps;
		if (!(one && two)) {
			throw new Error("no steps");
		}
		const saved = await saveChallengeSet(root, id, {
			...form,
			name: "Better pack",
			newPlayersOnly: true,
			steps: [
				{ ...two, opensAfterHours: 10 },
				{
					...one,
					name: "First",
					points: [7],
					rewards: [{ itemId: String(trail), quantity: 1 }],
				},
				{
					description: "",
					goal: {
						completion: "any",
						objectives: [
							{
								lawModuleId: String(kill),
								map: "",
								name: "Kills",
								parameters: "",
								points: 5,
							},
							{
								lawModuleId: String(wave),
								map: "",
								name: "A wave",
								parameters: "",
								points: 1,
							},
						],
					},
					name: "Three",
					opensAfterHours: null,
					points: [],
					rewards: [],
				},
			],
		});
		expect(saved).toMatchObject({
			name: "Better pack",
			newPlayersOnly: true,
		});
		expect(saved.steps.map((step) => step.name)).toEqual([
			"Two",
			"First",
			"Three",
		]);
		expect(saved.steps[0]?.opensAfterHours).toBe(10);
		// The rules of a kept goal stay.
		expect(saved.steps[1]?.goals).toEqual([
			{
				code: "kill",
				lawModuleId: String(kill),
				map: "",
				name: "",
				parameters: "scout!SELF",
				points: 7,
			},
		]);
		expect(saved.steps[1]?.rewards.map((r) => r.name)).toEqual(["Trail: Test"]);
		expect(saved.steps[2]).toMatchObject({ completion: "any" });
		expect(saved.steps[2]?.goals.map((goal) => goal.points)).toEqual([5, 1]);
	});

	test("a new goal starts the running players at zero", async () => {
		const id = await seed();
		const form = formOf(await challengeSetDetail(root, id));
		const [one] = form.steps;
		if (!one?.id) {
			throw new Error("no step");
		}
		const row = await player(one.id, id, "active");
		one.goal = {
			lawModuleId: String(wave),
			map: "",
			parameters: "",
			points: 2,
		};
		await saveChallengeSet(root, id, form);
		expect((await UserChallengeModel.findById(row._id).lean())?.progress).toBe(
			0
		);
		const step = await ChallengeModel.findById(one.id).lean();
		expect(step).toMatchObject({ parameters: "", points: 2 });
		expect(String(step?.lawModuleId)).toBe(String(wave));
	});

	test("a step goes with its rewards and rows, but not once it is finished", async () => {
		const id = await seed();
		const form = formOf(await challengeSetDetail(root, id));
		const [one, two] = form.steps;
		if (!(one?.id && two?.id)) {
			throw new Error("no steps");
		}
		await player(one.id, id, "completed");
		await player(two.id, id, "active");
		await expect(
			saveChallengeSet(root, id, { ...form, steps: [two] })
		).rejects.toThrow("Players already finished");
		await saveChallengeSet(root, id, { ...form, steps: [one] });
		expect(await ChallengeModel.countDocuments({ setId: id })).toBe(1);
		expect(await ChallengeRewardModel.countDocuments({})).toBe(1);
		expect(await UserChallengeModel.countDocuments({})).toBe(1);
	});
});

describe("refused", () => {
	test("a form that is older than the last change", async () => {
		const id = await seed();
		const form = formOf(await challengeSetDetail(root, id));
		await saveChallengeSet(root, id, { ...form, name: "Mine" });
		await expect(
			saveChallengeSet(root, id, { ...form, name: "Theirs" })
		).rejects.toMatchObject({ code: "EDIT_CONFLICT" });
		expect((await ChallengeSetModel.findById(id).lean())?.name).toBe("Mine");
	});

	test("other staff on a contract they did not make", async () => {
		const id = await seed();
		await expect(challengeSetDetail(mod, id)).rejects.toMatchObject({
			code: "FORBIDDEN",
		});
		const own = await seed({ authorId: mod.userId });
		const form = formOf(await challengeSetDetail(mod, own));
		await expect(
			saveChallengeSet(mod, own, { ...form, newPlayersOnly: true })
		).rejects.toMatchObject({ code: "FORBIDDEN" });
		expect(await saveChallengeSet(mod, own, form)).toMatchObject({
			name: "Pack",
		});
	});

	test.each(["step", "bonus"])(
		"other work while the %s pays a reward of root",
		async (place) => {
			const gift = { itemId: String(giftCard), quantity: 1 };
			const own = { itemId: String(trail), quantity: 1 };
			const id = await seed({ authorId: mod.userId, rewardRequirement: 2 });
			const [first, last] = formOf(await challengeSetDetail(root, id)).steps;
			if (!(first && last)) {
				throw new Error("no steps");
			}
			await saveChallengeSet(root, id, {
				...formOf(await challengeSetDetail(root, id)),
				rewards: place === "bonus" ? [gift] : [],
				steps: [
					{ ...first, rewards: place === "step" ? [gift] : [own] },
					{ ...last, rewards: [own] },
				],
			});
			const form = formOf(await challengeSetDetail(mod, id));
			const [one, two] = form.steps;
			if (!(one && two)) {
				throw new Error("no steps");
			}
			const goal = {
				lawModuleId: String(kill),
				map: "",
				parameters: "",
				points: 1,
			};
			const changes: Partial<EditSetInput>[] = [
				{ rewardRequirement: 1 },
				{ steps: [one] },
				{ steps: [one, two, { ...two, goal, id: undefined }] },
				{ steps: [{ ...one, goal }, two] },
				{ steps: [{ ...one, points: [1] }, two] },
				{ steps: [one, { ...two, opensAfterHours: 1 }] },
			];
			for (const change of changes) {
				// biome-ignore lint/performance/noAwaitInLoops: each is refused on the same form
				await expect(
					saveChallengeSet(mod, id, { ...form, ...change })
				).rejects.toMatchObject({ code: "FORBIDDEN" });
			}
			await expect(
				createChallenge(mod, {
					...goal,
					description: "",
					name: "Three",
					rewards: [],
					setId: id,
					unlockAt: null,
				})
			).rejects.toMatchObject({ code: "FORBIDDEN" });
			// Words and order are free, and so is the work once the card is off.
			const saved = await saveChallengeSet(mod, id, {
				...form,
				name: "Renamed",
				steps: [two, one],
			});
			expect(saved.name).toBe("Renamed");
			const off = await saveChallengeSet(mod, id, {
				...form,
				rewardRequirement: 1,
				rewards: [],
				steps: [{ ...one, points: [1], rewards: [own] }, two],
				version: saved.version,
			});
			expect(off.steps[0]?.goals[0]?.points).toBe(1);
		}
	);

	test("more than the limit of one item, spread over several rows", async () => {
		const id = await seed({ authorId: mod.userId });
		const form = formOf(await challengeSetDetail(mod, id));
		const [one, two] = form.steps;
		if (!(one && two)) {
			throw new Error("no steps");
		}
		const three = { itemId: String(trail), quantity: 3 };
		await expect(
			saveChallengeSet(mod, id, { ...form, rewards: [three, three] })
		).rejects.toMatchObject({ code: "INVALID_INPUT" });
		// The limit is for one place: a step and the bonus have their own.
		const saved = await saveChallengeSet(mod, id, {
			...form,
			rewards: [three],
			steps: [{ ...one, rewards: [...one.rewards, three] }, two],
		});
		// What the bonus pays already counts too.
		await expect(
			saveChallengeSet(mod, id, {
				...form,
				rewards: [three, three],
				version: saved.version,
			})
		).rejects.toMatchObject({ code: "INVALID_INPUT" });
	});

	test("a reward of root anywhere but where root put it", async () => {
		const id = await seed({ authorId: mod.userId });
		const gift = { itemId: String(giftCard), quantity: 1 };
		const first = formOf(await challengeSetDetail(root, id));
		await saveChallengeSet(root, id, {
			...first,
			steps: first.steps.map((step, i) =>
				i === 0 ? { ...step, rewards: [gift] } : step
			),
		});
		const form = formOf(await challengeSetDetail(mod, id));
		const [one, two] = form.steps;
		if (!(one && two)) {
			throw new Error("no steps");
		}
		const added = {
			...two,
			goal: {
				lawModuleId: String(kill),
				map: "",
				parameters: "",
				points: 1,
			},
			id: undefined,
			rewards: [gift],
		};
		const copies: Partial<EditSetInput>[] = [
			{ rewards: [gift] },
			{ steps: [one, { ...two, rewards: [gift] }] },
			{ steps: [one, two, added] },
			{ steps: [{ ...one, rewards: [gift, gift] }, two] },
			{ steps: [{ ...one, rewards: [{ ...gift, quantity: 2 }] }, two] },
		];
		for (const copy of copies) {
			// biome-ignore lint/performance/noAwaitInLoops: each is refused on the same form
			await expect(
				saveChallengeSet(mod, id, { ...form, ...copy })
			).rejects.toMatchObject({ code: "FORBIDDEN" });
		}
		const saved = await saveChallengeSet(mod, id, form);
		expect(saved.steps.map((step) => step.rewards.map((r) => r.name))).toEqual([
			["Gift Card"],
			["Gems"],
		]);
	});

	test("the campaign of an event, which the server keeps itself", async () => {
		const id = await seed({ eventId: new mongoose.Types.ObjectId() });
		await expect(challengeSetDetail(root, id)).rejects.toMatchObject({
			code: "INVALID_INPUT",
		});
	});
});
