// bun test apps/server/src/services/stats/bot-count-repair.test.ts
// The one-time repair of the counts that took the bots off twice (#2043):
// samples, hourly rows and daily peaks; right rows stay, a second run changes
// nothing, and a row changed in between is left alone.
import { describe, expect, test } from "bun:test";
import {
	mongoose,
	ServerStatDailyModel,
	ServerStatHourModel,
	ServerStatModel,
} from "@hype/db";

import { BOT_COUNT_REPAIR_ID, repairBotCounts } from "./bot-count-repair";
import { rollupSampleHours } from "./sample-rollup";
import { ObjectId, seed, setupStatsDatabase } from "./stats.fixtures";

setupStatsDatabase();

const IP = "1.2.3.4:27015";
const DAY = "2026-12-20";
const at = (time: string, day = DAY) => new Date(`${day}T${time}:00.000Z`);
const serverId = new ObjectId();

const row = (date: Date, players: number, bots: number) => ({
	bots,
	date,
	ip: IP,
	map: "pl_upward",
	players,
	serverId,
});

/** Saved as people only: 3 people and 5 bots, then 4 and 2. */
async function seedBroken() {
	await seed(ServerStatModel, [
		row(at("10:00"), 3, 5),
		row(at("10:05"), 4, 2),
		// No bots, and saved after the fix: both right already.
		row(at("11:00"), 6, 0),
		row(at("06:10", "2026-12-23"), 8, 5),
	]);
	await rollupSampleHours(at("00:00"), at("12:00", "2026-12-23"));
	await ServerStatDailyModel.create({ day: DAY, ip: IP, peak: 2 });
}

const people = async () =>
	(await ServerStatModel.find({}).sort({ date: 1 }).lean()).map(
		(r) => r.players
	);
const hourAt = (hour: Date) =>
	ServerStatHourModel.findOne({ hour }, { _id: 0 }).orFail().lean();
const peak = async () =>
	(await ServerStatDailyModel.findOne({ day: DAY }).orFail().lean()).peak;
const backups = () => mongoose.connection.collection("data_migration_backups");
const forget = () =>
	mongoose.connection
		.collection<{ _id: string }>("data_migrations")
		.deleteOne({ _id: BOT_COUNT_REPAIR_ID });

describe("repairBotCounts", () => {
	test("repairs the samples, the hour and the day, and leaves right rows", async () => {
		await seedBroken();
		const right = await hourAt(at("11:00"));
		const later = await hourAt(at("06:00", "2026-12-23"));

		expect(await repairBotCounts({ dryRun: true })).toMatchObject({
			hours: 2,
			hoursBelowZero: 0,
			samples: 2,
		});
		expect(await people()).toEqual([3, 4, 6, 8]);
		expect(await backups().countDocuments()).toBe(0);

		expect(await repairBotCounts()).toMatchObject({
			changed: 0,
			days: 1,
			hours: 1,
			hoursBelowZero: 0,
			missed: 0,
			samples: 2,
		});
		expect(await people()).toEqual([8, 6, 6, 8]);
		expect(await hourAt(at("10:00"))).toMatchObject({
			humansMax: 4,
			humansPosSum: 7,
			humansSum: 7,
			n: 2,
			playersMax: 8,
			playersSum: 14,
		});
		expect(await hourAt(at("11:00"))).toEqual(right);
		expect(await hourAt(at("06:00", "2026-12-23"))).toEqual(later);
		// The busiest moment of the day: the 6 people at 11:00.
		expect(await peak()).toBe(6);
		// Two samples, one hour and one day.
		expect(await backups().countDocuments()).toBe(4);
	});

	test("a second run changes nothing, with or without the marker", async () => {
		await seedBroken();
		await repairBotCounts();
		const hour = await hourAt(at("10:00"));
		expect(await repairBotCounts()).toBeNull();
		await forget();
		expect(await repairBotCounts()).toMatchObject({
			days: 0,
			hours: 0,
			samples: 0,
		});
		expect(await people()).toEqual([8, 6, 6, 8]);
		expect(await hourAt(at("10:00"))).toEqual(hour);
	});

	test("a sample changed in between is left, and the run is not marked done", async () => {
		await seedBroken();
		const report = await repairBotCounts({
			beforeWrite: async () => {
				await ServerStatModel.updateOne(
					{ date: at("10:00") },
					{ $set: { players: 9 } }
				);
			},
		});
		expect(report).toMatchObject({ missed: 1, samples: 1 });
		expect(await people()).toEqual([9, 6, 6, 8]);
		expect(await repairBotCounts()).toMatchObject({
			changed: 1,
			missed: 0,
			samples: 0,
		});
		expect(await people()).toEqual([9, 6, 6, 8]);
		expect(await repairBotCounts()).toBeNull();
	});

	test("an hour without samples is worked out from the row", async () => {
		await seedBroken();
		await ServerStatModel.deleteMany({ date: { $lt: at("12:00") } });
		expect(await repairBotCounts()).toMatchObject({
			hours: 1,
			peaksUnknown: 1,
		});
		expect(await hourAt(at("10:00"))).toMatchObject({
			humansMax: 4,
			humansSum: 7,
			playersMax: 4,
			playersSum: 14,
		});
		await forget();
		expect(await repairBotCounts()).toMatchObject({ hours: 0 });
	});
});
