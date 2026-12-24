// Challenges with several objectives in the Campaign Factory (titantf/titan#248;
// local replica set, throwaway database).
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	LawModuleModel,
	mongoose,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { createChallenge } from "./factory";

setDefaultTimeout(60_000);

const root = {
	isRoot: true,
	steamId: null,
	userId: new mongoose.Types.ObjectId(),
};

let kill = "";
let damage = "";
let setId = "";

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
});

beforeEach(async () => {
	await resetTestDatabase();
	const category = await ChallengeCategoryModel.create({ name: "Events" });
	const set = await ChallengeSetModel.create({
		categoryId: category._id,
		name: "Pack",
	});
	const modules = await LawModuleModel.insertMany([
		{ code: "kill" },
		{ code: "damage" },
	]);
	kill = String(modules[0]?._id);
	damage = String(modules[1]?._id);
	setId = String(set._id);
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const base = () => ({
	description: "",
	name: "Mixed",
	rewards: [],
	setId,
	unlockAt: null,
});

const objectives = () => [
	{ lawModuleId: kill, map: "", name: "Kills", parameters: "", points: 10 },
	{ lawModuleId: damage, map: "", name: "Damage", parameters: "", points: 500 },
];

describe("createChallenge", () => {
	test("one module is stored as before", async () => {
		const { id } = await createChallenge(root, {
			...base(),
			lawModuleId: kill,
			map: "pl_",
			parameters: "scout!SELF",
			points: 25,
		});
		const row = await ChallengeModel.findById(id).lean();
		expect(row).toMatchObject({
			map: "pl_",
			parameters: "scout!SELF",
			points: 25,
		});
		expect(String(row?.lawModuleId)).toBe(kill);
		expect(row && "objectives" in row).toBe(false);
		expect(row && "completion" in row).toBe(false);
	});

	test("points is how many objectives finish it: all, or one", async () => {
		for (const [completion, points] of [
			["all", 2],
			["any", 1],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: two small cases, one after the other
			const { id } = await createChallenge(root, {
				...base(),
				completion,
				objectives: objectives(),
			});
			const row = await ChallengeModel.findById(id).lean();
			expect(row).toMatchObject({ completion, points });
			expect(
				row?.objectives?.map((o) => [String(o.lawModuleId), o.name, o.points])
			).toEqual([
				[kill, "Kills", 10],
				[damage, "Damage", 500],
			]);
		}
	});

	test("every module has to exist", async () => {
		const [first] = objectives();
		const unknown = {
			lawModuleId: String(new mongoose.Types.ObjectId()),
			map: "",
			name: "Unknown",
			parameters: "",
			points: 1,
		};
		await expect(
			createChallenge(root, {
				...base(),
				completion: "all",
				objectives: first ? [first, unknown] : [unknown],
			})
		).rejects.toThrow("Unknown goal module.");
		expect(await ChallengeModel.countDocuments({})).toBe(0);
	});
});
