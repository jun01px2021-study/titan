// HTTP checks of /api/farm/guild-land in the full app: who sees the map, what
// each rank may do, a request sent twice, and a guild that disbands. The
// rules of the land are in services/farm/guild-land.test.ts.
import { describe, expect, test } from "bun:test";
import type {
	GuildLandMap,
	GuildLandMine,
} from "@hype/contracts/farm-guild-land";
import { GUILD_LAND } from "@hype/contracts/farm-guild-land-rules";

import {
	call,
	callApi,
	crew,
	db,
	errorCode,
	registerGuildTestDb,
	type TestUser,
} from "./guilds-test-kit";

registerGuildTestDb();

const land = (
	method: string,
	path: string,
	user: TestUser | null,
	body?: unknown,
	key?: string
) => callApi(method, `/api/farm/guild-land${path}`, user, { body, key });

const mine = async (user: TestUser) =>
	(await (await land("GET", "/mine", user)).json()) as GuildLandMine;

const fund = (user: TestUser) =>
	db.ProfileModel.updateOne(
		{ userId: user.id },
		{ $set: { credits: 2 * GUILD_LAND.priceCents } }
	);

describe("/api/farm/guild-land", () => {
	test("shows the map to everyone and the rest to signed-in players", async () => {
		const res = await land("GET", "", null);
		expect(res.status).toBe(200);
		const { plots } = (await res.json()) as GuildLandMap;
		expect(plots).toHaveLength(GUILD_LAND.plots);
		expect((await land("GET", "/mine", null)).status).toBe(401);
		expect((await land("POST", "/buy", null, { number: 1 })).status).toBe(401);
	});

	test("the officers buy and plant, every member waters and pays", async () => {
		const { member, officer } = await crew();
		await Promise.all([fund(member), fund(officer)]);
		const refused = await land("POST", "/buy", member, { number: 3 });
		expect(refused.status).toBe(403);
		expect(await errorCode(refused)).toBe("GUILD_RANK_TOO_LOW");
		expect((await land("POST", "/buy", officer, { number: 3 })).status).toBe(
			200
		);
		const plant = { cropId: "corn" };
		expect((await land("POST", "/plant", member, plant)).status).toBe(403);
		expect((await land("POST", "/plant", officer, plant)).status).toBe(200);
		expect((await land("POST", "/water", member, { amount: 10 })).status).toBe(
			200
		);
		const seen = await mine(member);
		expect(seen.manages).toBe(false);
		expect(seen.plot?.crop?.water).toBe(10);
		const upkeep = { paidUntil: seen.plot?.paidUntil };
		expect((await land("POST", "/upkeep", member, upkeep)).status).toBe(200);
		expect(await errorCode(await land("POST", "/collect", member))).toBe(
			"NOTHING_TO_COLLECT"
		);
	});

	test("a purchase sent twice is one purchase", async () => {
		const { owner } = await crew();
		await fund(owner);
		const key = crypto.randomUUID();
		const send = () => land("POST", "/buy", owner, { number: 4 }, key);
		expect((await send()).status).toBe(200);
		expect((await send()).status).toBe(200);
		const profile = await db.ProfileModel.findOne({ userId: owner.id }).lean();
		expect(profile?.credits).toBe(GUILD_LAND.priceCents);
	});

	test("refuses plots and crops there are none of", async () => {
		const { owner } = await crew();
		const statuses = await Promise.all([
			land("POST", "/buy", owner, { number: 0 }),
			land("POST", "/buy", owner, { number: GUILD_LAND.plots + 1 }),
			land("POST", "/plant", owner, { cropId: "squash" }),
			land("POST", "/water", owner, { amount: 5 }),
		]);
		expect(statuses.map((res) => res.status)).toEqual([400, 400, 400, 400]);
	});

	test("a guild that disbands gives its land back", async () => {
		const { guild, owner } = await crew();
		await fund(owner);
		expect((await land("POST", "/buy", owner, { number: 5 })).status).toBe(200);
		const gone = await call("DELETE", `/${guild.tag}`, owner);
		expect(gone.status).toBeLessThan(300);
		const map = (await (await land("GET", "", null)).json()) as GuildLandMap;
		expect(map.plots[4]?.guild).toBeNull();
	});
});
