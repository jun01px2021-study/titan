// The staff page Retention over HTTP (#2091): admins only, saved days only.
import { expect, test } from "bun:test";
import { dayAfter, type PlayerReturn } from "@hype/contracts/player-return";
import { utcDay } from "@hype/contracts/utc-day";
import { mongoose, PlayerReturnDayModel } from "@hype/db";

import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, staff } = await loadParityAdminSuite();
const PATH = "/api/admin/retention";
const { ObjectId } = mongoose.Types;
const TWO_DAYS = /^titan\.tf US \| Machine Attacks \(\d+ \w+ to \d+ \w+\)$/;
const ONE_DAY = /^titan\.tf US \| Machine Attacks \(\d+ \w+\)$/;

test("only admins read it", async () => {
	expect((await call("GET", PATH, { user: staff.mod })).status).toBe(403);
	expect((await call("GET", PATH, { user: staff.admin })).status).toBe(200);
});

test("a wrong filter is refused", async () => {
	for (const query of ["days=7", "server=1", "launcher=maybe"]) {
		// biome-ignore lint/performance/noAwaitInLoops: one request at a time
		const res = await call("GET", `${PATH}?${query}`, { user: staff.admin });
		expect(res.status).toBe(400);
	}
});

test("a saved day reaches the page", async () => {
	const day = dayAfter(utcDay(new Date()), -1);
	await PlayerReturnDayModel.create({
		countedAt: new Date(),
		day,
		rows: [{ connected: 7, gotIn: 3, segment: "new" }],
	});
	const res = await call("GET", `${PATH}?days=90`, { user: staff.admin });
	expect(res.status).toBe(200);
	const body = (await res.json()) as PlayerReturn;
	expect(body.days).toHaveLength(1);
	expect(body.days[0]).toMatchObject({
		complete: { back1: false },
		day,
		players: { new: { connected: 7, gotIn: 3 }, returning: { connected: 0 } },
	});
});

test("two servers of one name can be told apart in the filter", async () => {
	const first = String(new ObjectId());
	const second = String(new ObjectId());
	const today = utcDay(new Date());
	const day = (back: number, serverIds: string[], connected = 1) => ({
		countedAt: new Date(),
		day: dayAfter(today, -back),
		rows: serverIds.map((serverId) => ({
			connected,
			gotIn: connected,
			map: "mvm_decoy",
			segment: "new",
			serverId,
			serverName: "titan.tf US | Machine Attacks",
		})),
	});
	await PlayerReturnDayModel.create([
		day(2, [first, second]),
		day(3, [first]),
		// Players only moved there from another server: not a day of the label.
		day(4, [first, second], 0),
	]);
	const res = await call("GET", `${PATH}?days=30`, { user: staff.admin });
	const { options } = (await res.json()) as PlayerReturn;
	const names = [first, second].map(
		(id) => options.servers.find((server) => server.id === id)?.name
	);
	expect(names[0]).toMatch(TWO_DAYS);
	expect(names[1]).toMatch(ONE_DAY);
});
