// Lottery auto buy and safe tries leave a finished bulk job behind, in the
// same transaction as the tickets and tries: with their answer when they went
// through, and none when they did not.
import { beforeEach, describe, expect, test } from "bun:test";
import { BulkJobModel, SafeModel } from "@hype/db";

import { ensureOpenLottery } from "../casino/lottery";
import { buyRandomTickets } from "../casino/lottery-batch";
import { ensureActiveSafe } from "../casino/safe";
import { tryBatch } from "../casino/safe-batch";
import {
	clearCollections,
	codeOf,
	makeUser,
	setupTestDb,
} from "../casino/test-helpers";
import { getBulkJob, listBulkJobs } from "./views";

setupTestDb("bulk_jobs_record");
beforeEach(clearCollections);

describe("finished jobs of one-transaction kinds", () => {
	test("lottery auto buy", async () => {
		const user = await makeUser({ luckycoins: 5 });
		const lottery = await ensureOpenLottery();
		const result = await buyRandomTickets(user, {
			count: 8,
			lotteryId: String(lottery._id),
		});
		const { detail, job } = await getBulkJob(user.id, String(result.jobId));
		expect(detail).toEqual({ kind: "lottery", result });
		expect(job).toMatchObject({
			done: 5,
			kind: "lottery",
			seen: false,
			status: "done",
			total: 8,
		});
		const { jobs } = await listBulkJobs(user.id);
		expect(jobs.map(({ id }) => id)).toEqual([String(result.jobId)]);
	});

	test("safe tries", async () => {
		const user = await makeUser({ luckycoins: 100 });
		const safe = await SafeModel.findById((await ensureActiveSafe())._id)
			.select("+code")
			.lean();
		const code = safe?.code ?? 0;
		const wrong = [1, 2, 3].map((n) => (code + n) % 10_000);
		const result = await tryBatch(user, { codes: wrong });
		const { detail, job } = await getBulkJob(user.id, String(result.jobId));
		expect(detail).toEqual({ kind: "safe", result });
		expect(job).toMatchObject({ done: 3, kind: "safe", total: 3 });
	});

	test("nothing bought, nothing kept", async () => {
		const user = await makeUser({ luckycoins: 0 });
		const lottery = await ensureOpenLottery();
		const input = { count: 3, lotteryId: String(lottery._id) };
		expect(await codeOf(buyRandomTickets(user, input))).toBe("INSUFFICIENT");
		expect(await BulkJobModel.countDocuments({})).toBe(0);
	});
});
