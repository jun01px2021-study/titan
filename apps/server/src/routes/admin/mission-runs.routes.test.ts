// Staff marking an MvM run invalid or valid again (#1831): the run and its
// waves, the staff log with the reason, and who may.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	mongoose,
	NovusMissionCompletionModel,
	NovusWaveModel,
	ServerLogModel,
} from "@hype/db";

import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();

const REASON = "The robots stood still in every wave.";
const ROW = {
	map: "mvm_coaltown",
	popfile: "mvm_coaltown_advanced",
	steamId: "76561198600000001",
	teamSize: 1,
	time: 100,
	x1000: false,
};

beforeAll(async () => {
	await Promise.all([
		NovusMissionCompletionModel.init(),
		NovusWaveModel.init(),
	]);
});

beforeEach(async () => {
	await Promise.all([
		NovusMissionCompletionModel.deleteMany({}),
		NovusWaveModel.deleteMany({}),
	]);
});

/** A saved run with one wave; its id. */
async function saveRun(extra: Record<string, unknown>): Promise<string> {
	const sessionId = new mongoose.Types.ObjectId();
	const row = { ...ROW, ...extra, sessionId };
	await NovusMissionCompletionModel.collection.insertOne({
		...row,
		completedAt: new Date(),
	});
	await NovusWaveModel.collection.insertOne({
		...row,
		playedAt: new Date(),
		success: true,
		wave: 1,
	});
	return String(sessionId);
}

const mark = (id: string, valid: boolean, user = staff.mod) =>
	call("POST", `/api/admin/mission-runs/${id}/valid`, {
		body: { reason: REASON, valid },
		user,
	});

const codeOf = async (res: Response) =>
	((await res.json()) as { error: { code: string } }).error.code;

/** The marks of the run and of its wave, which are always the same. */
async function marksOf(id: string) {
	const sessionId = new mongoose.Types.ObjectId(id);
	const [run, wave] = await Promise.all([
		NovusMissionCompletionModel.collection.findOne({ sessionId }),
		NovusWaveModel.collection.findOne({ sessionId }),
	]);
	const marks = [run, wave].map((row) => [row?.unranked, row?.invalid]);
	expect(marks[0]).toEqual(marks[1]);
	return marks[0];
}

describe("staff and the MvM records", () => {
	test("a run goes off the records and comes back", async () => {
		const id = await saveRun({ unranked: "" });
		expect((await mark(id, false)).status).toBe(200);
		expect(await marksOf(id)).toEqual(["admin", "staff"]);
		const again = await mark(id, false);
		expect(again.status).toBe(409);
		expect(await codeOf(again)).toBe("RUN_UNCHANGED");
		expect((await mark(id, true)).status).toBe(200);
		expect(await marksOf(id)).toEqual(["", undefined]);
		expect((await mark(id, true)).status).toBe(409);
		const logs = await ServerLogModel.find({ message: { $regex: id } }).lean();
		expect(logs).toHaveLength(2);
		for (const log of logs) {
			expect(log.message).toContain(REASON);
		}
	});

	test("a run a command made invalid is what it was before", async () => {
		const id = await saveRun({
			invalid: "god",
			invalidWave: 2,
			unranked: "late",
			validUnranked: "late",
		});
		expect((await mark(id, true)).status).toBe(200);
		expect(await marksOf(id)).toEqual(["late", undefined]);
	});

	test("another reason stays, also when nobody noted it", async () => {
		const id = await saveRun({ invalid: "command", unranked: "settings" });
		expect((await mark(id, true)).status).toBe(200);
		expect(await marksOf(id)).toEqual(["settings", undefined]);
	});

	test("a run nobody finished counts again with its waves", async () => {
		const sessionId = new mongoose.Types.ObjectId();
		const wave = { ...ROW, playedAt: new Date(), sessionId, success: true };
		await NovusWaveModel.collection.insertMany([
			{ ...wave, unranked: "", wave: 1 },
			{
				...wave,
				invalid: "command",
				invalidWave: 2,
				unranked: "admin",
				validUnranked: "",
				wave: 2,
			},
		]);
		const id = String(sessionId);
		expect((await mark(id, true)).status).toBe(200);
		const left = { $or: [{ invalid: { $ne: null } }, { unranked: "admin" }] };
		expect(await NovusWaveModel.countDocuments(left)).toBe(0);
		expect((await mark(id, true)).status).toBe(409);
	});

	test("not for players, and only for a saved run", async () => {
		const id = await saveRun({ unranked: "" });
		const player = await makeUser("user");
		expect((await mark(id, false, player)).status).toBe(403);
		expect(await marksOf(id)).toEqual(["", undefined]);
		const other = await mark(String(new mongoose.Types.ObjectId()), false);
		expect(other.status).toBe(404);
		expect(await codeOf(other)).toBe("RUN_NOT_FOUND");
	});
});
