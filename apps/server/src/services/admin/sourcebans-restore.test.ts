// The SourceBans restore (#600) against a database: a dry run and a refused
// plan write nothing; a write puts the ban back as SourceBans had it, bans the
// account, leaves staff alone, keeps a backup and a staff log row; a second
// run changes nothing.
import { beforeAll, describe, expect, test } from "bun:test";

import {
	AccountModel,
	BanModel,
	mongoose,
	ServerLogModel,
	UserModel,
} from "@hype/db";
import { makeUser, setupAdminDatabase } from "./admin.fixtures";
import { RESTORE_ID, restoreSourceBans } from "./sourcebans-restore";
import { countResult } from "./sourcebans-restore-plan";

setupAdminDatabase();

const LIFT = new Date("2026-12-14T04:27:46.312Z");
const NOW = new Date("2026-12-22T00:00:00Z");
const START = new Date("2025-03-01T00:00:00Z");
const EXPECTED = { permanent: 2, timed: 0 };
const LOGGED_RE = /#600/;
const STEAM64_BASE = 76_561_197_960_265_728n;

const steam2 = (steamId: string) => {
	const account = BigInt(steamId) - STEAM64_BASE;
	return `STEAM_0:${account % 2n}:${account / 2n}`;
};

const backups = () => mongoose.connection.collection("data_migration_backups");

describe("SourceBans restore", () => {
	let player: Awaited<ReturnType<typeof makeUser>>;
	let staff: Awaited<ReturnType<typeof makeUser>>;
	let issuer: Awaited<ReturnType<typeof makeUser>>;

	const rowOf = (sbppId: number) => BanModel.findOne({ sbppId }).lean();
	const run = (write: boolean, expected = EXPECTED) =>
		restoreSourceBans({ expected, now: NOW, write });

	beforeAll(async () => {
		player = await makeUser();
		staff = await makeUser("mod");
		issuer = await makeUser("admin");
		await AccountModel.create({
			accountId: "100000000000000001",
			providerId: "discord",
			userId: player.id,
		});
		const created = START.getTime() / 1000;
		const copy = (bid: number, steamId: string) => ({
			aid: 3,
			authid: steam2(steamId),
			bid,
			created,
			ends: created,
			length: 0,
			RemoveType: null,
			reason: "aimbot",
		});
		const db = mongoose.connection;
		await db.collection("legacy_bans_admins").insertOne({
			aid: 3,
			authid: steam2(issuer.steamId),
		});
		await db
			.collection("legacy_bans_bans")
			.insertMany([
				copy(1, player.steamId),
				copy(2, staff.steamId),
				{ ...copy(3, player.steamId), RemoveType: "U" },
			]);
		await BanModel.create(
			[1, 2, 3].map((sbppId) => ({
				createdAt: START,
				permanent: true,
				reason: "aimbot",
				revokedAt: LIFT,
				sbppId,
				steamId: sbppId === 2 ? staff.steamId : player.steamId,
			}))
		);
	});

	test("a dry run and a wrong count write nothing", async () => {
		const dry = await run(false);
		expect(dry.refused).toEqual([]);
		expect(countResult(dry.rows, "restore")).toBe(1);
		expect(countResult(dry.rows, "staff")).toBe(1);
		expect(dry.reach.plan).toEqual({ discord: 1, players: 2, signedIn: 0 });
		expect(dry.liftedInWindow).toBe(3);

		const refused = await run(true, { permanent: 93, timed: 1 });
		expect(refused.refused).toHaveLength(1);
		expect(refused.restored).toBe(0);
		expect((await rowOf(1))?.revokedAt).toEqual(LIFT);
		expect(await backups().countDocuments({ migration: RESTORE_ID })).toBe(0);
	});

	test("a write restores the ban once, with a backup and a log row", async () => {
		const done = await run(true);
		expect(done.restored).toBe(1);

		const ban = await rowOf(1);
		expect(ban?.revokedAt).toBeUndefined();
		expect(ban?.createdAt).toEqual(START);
		expect(ban?.reason).toBe("aimbot");
		expect(String(ban?.bannedById)).toBe(String(issuer.id));
		expect((await rowOf(2))?.revokedAt).toEqual(LIFT);
		expect((await rowOf(3))?.revokedAt).toEqual(LIFT);

		const user = await UserModel.findById(player.id).lean();
		expect(user?.banned).toBe(true);
		expect(user?.banReason).toBe("aimbot");
		expect((await UserModel.findById(staff.id).lean())?.banned).toBe(false);

		const saved = await backups()
			.find({ coll: "ban", migration: RESTORE_ID })
			.toArray();
		expect(saved).toHaveLength(1);
		expect(saved[0]?.before.revokedAt).toEqual(LIFT);
		expect(await ServerLogModel.countDocuments({ message: LOGGED_RE })).toBe(1);

		const again = await run(true);
		expect(again.refused).toEqual([]);
		expect(again.restored).toBe(0);
		expect(countResult(again.rows, "restored")).toBe(1);
		expect(await ServerLogModel.countDocuments({ message: LOGGED_RE })).toBe(1);
	});
});
