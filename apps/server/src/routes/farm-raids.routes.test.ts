// HTTP checks of /api/farm/raids and of a raid run in the full app. The rules
// are in services/farm/raids.test.ts.
import { describe, expect, test } from "bun:test";
import { DEFENCE_ERRORS } from "@hype/contracts/farm-defence";
import { defenceDay } from "@hype/contracts/farm-defence-rules";
import { GUILD_LAND } from "@hype/contracts/farm-guild-land-rules";
import type { FarmRaids } from "@hype/contracts/farm-raid";

import {
	callApi,
	crew,
	db,
	errorCode,
	registerGuildTestDb,
	type TestUser,
} from "./guilds-test-kit";

registerGuildTestDb();

const raids = async (user: TestUser | null) => {
	const res = await callApi("GET", "/api/farm/raids", user, {});
	expect(res.status).toBe(200);
	return (await res.json()) as FarmRaids;
};

const defend = (user: TestUser | null, day = defenceDay(new Date())) =>
	callApi("POST", "/api/farm/defence/runs", user, {
		body: { day, mode: "raid" },
	});

describe("/api/farm/raids", () => {
	test("everyone reads the raids, only players collect", async () => {
		const seen = await raids(null);
		expect(seen.me).toBeNull();
		expect(seen.week.rows).toEqual([]);
		const collect = (user: TestUser | null) =>
			callApi("POST", "/api/farm/raids/collect", user, {});
		expect((await collect(null)).status).toBe(401);
		const { member } = await crew();
		const nothing = await collect(member);
		expect(nothing.status).toBe(409);
		expect(await errorCode(nothing)).toBe("NOTHING_TO_COLLECT");
	});

	test("land bought today has no raid to defend yet", async () => {
		const { member, owner } = await crew();
		expect((await defend(null)).status).toBe(401);
		expect(await errorCode(await defend(member))).toBe("NO_GUILD_LAND");
		await db.ProfileModel.updateOne(
			{ userId: owner.id },
			{ $set: { credits: GUILD_LAND.priceCents } }
		);
		const bought = await callApi("POST", "/api/farm/guild-land/buy", owner, {
			body: { number: 5 },
		});
		expect(bought.status).toBe(200);
		expect((await raids(member)).me).toEqual({
			canDefend: false,
			row: 1,
			waves: 0,
		});
		const refused = await defend(member);
		expect(refused.status).toBe(409);
		expect(await errorCode(refused)).toBe(DEFENCE_ERRORS.raidClosed);
	});
});
