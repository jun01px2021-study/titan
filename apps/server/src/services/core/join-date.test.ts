// Join dates (#1826): an empty date, the import's zero date and any date from
// before Titan count as not known, everywhere a join date is read.
import { describe, expect, test } from "bun:test";
import { yearsBetween } from "@hype/contracts/medal-progress";
import {
	LegacyVeteranModel,
	mongoose,
	ProfileModel,
	UserModel,
} from "@hype/db";

import { setupTestDb } from "../commerce/test-helpers";
import { medalSourcesOf } from "../medals/items";
import { medalProgress } from "../medals/progress";
import { standingOf } from "../player-contracts/gates";
import { joinDateOrNull, oldestJoinDate } from "./join-date";

setupTestDb("join_date");

const ZERO = new Date(0);
const BEFORE_TITAN = new Date("2014-05-01T00:00:00.000Z");
const JOINED = new Date("2019-04-02T10:20:30.000Z");
const TITAN1 = "2018-06-13T00:00:00.000Z";

let seq = 0;

/** An account made on `createdAt`; `roster` puts it on the Titan 2 roster. */
async function account(
	createdAt: Date,
	roster?: { firstActivityAt?: Date; joinedAt: Date | null }
) {
	seq += 1;
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(76_561_198_430_000_000n + BigInt(seq));
	await UserModel.collection.insertOne({
		_id: userId,
		createdAt,
		email: `${steamId}@steam.invalid`,
		name: `join-${seq}`,
		steamId,
	});
	await ProfileModel.collection.insertOne({
		name: `join-${seq}`,
		steamId,
		userId,
		...(roster ? { legacyId: seq } : {}),
	});
	if (roster) {
		await LegacyVeteranModel.collection.insertOne({
			legacyId: seq,
			steamId,
			...roster,
		});
	}
	const since = async () =>
		(await medalProgress({ createdAt, steamId, userId: String(userId) }))
			.memberSince;
	return { since, userId };
}

describe("a real join date", () => {
	test("empty, zero and before Titan are not known", () => {
		for (const value of [undefined, null, "", 0, ZERO, BEFORE_TITAN]) {
			expect(joinDateOrNull(value)).toBeNull();
		}
		expect(joinDateOrNull(new Date("2015-11-09T23:59:59.000Z"))).toBeNull();
		expect(joinDateOrNull(JOINED)).toEqual(JOINED);
	});

	test("the oldest real one wins, never a wrong one", () => {
		const later = new Date("2021-01-01T00:00:00.000Z");
		expect(oldestJoinDate(ZERO, later, null, JOINED, BEFORE_TITAN)).toEqual(
			JOINED
		);
		expect(oldestJoinDate(ZERO, null, undefined)).toBeNull();
	});
});

describe("years with Titan", () => {
	test("a zero account date gives way to the roster's date", async () => {
		const player = await account(ZERO, { joinedAt: JOINED });
		expect(await player.since()).toBe(JOINED.toISOString());
	});

	test("a Titan 1 player without a date has the first recorded activity", async () => {
		const at = new Date("2017-02-10T12:00:00.000Z");
		const player = await account(ZERO, { firstActivityAt: at, joinedAt: null });
		expect(await player.since()).toBe(at.toISOString());
	});

	test("without any activity they were there before Titan 2's first join", async () => {
		expect(await (await account(ZERO, { joinedAt: null })).since()).toBe(
			TITAN1
		);
		expect(await (await account(ZERO, { joinedAt: ZERO })).since()).toBe(
			TITAN1
		);
		expect(
			await (await account(BEFORE_TITAN, { joinedAt: BEFORE_TITAN })).since()
		).toBe(TITAN1);
	});

	test("no real date at all is not known, and an ordinary account keeps its own", async () => {
		expect(await (await account(ZERO)).since()).toBeNull();
		expect(await (await account(JOINED)).since()).toBe(JOINED.toISOString());
	});

	test("the medals never count more years than Titan has", async () => {
		const player = await account(ZERO, { joinedAt: null });
		const now = new Date("2026-12-24T00:00:00.000Z");
		const read = await medalSourcesOf(player.userId, now);
		expect(read?.sources.years).toBe(8);
		expect(yearsBetween(new Date(TITAN1), now)).toBe(8);
		const unknown = await account(ZERO);
		expect(
			(await medalSourcesOf(unknown.userId, now))?.sources.years
		).toBeNull();
	});
});

test("contracts: a Titan 1 account is old, but not from 1970", async () => {
	const now = new Date("2026-12-24T00:00:00.000Z");
	const veteran = await account(ZERO, { joinedAt: null });
	expect((await standingOf(veteran.userId, now))?.accountDays).toBe(3116);
	const unknown = await account(ZERO);
	expect((await standingOf(unknown.userId, now))?.accountDays).toBe(0);
});
