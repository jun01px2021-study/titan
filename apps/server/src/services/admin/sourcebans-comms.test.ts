// The old SourceBans mutes and gags on the Ban Board (#433) against a
// database: a dry run writes nothing; a write copies the public fields only
// and makes no ban; a second run changes nothing; a changed row is brought up
// to date; the undo empties the board's copy and leaves the archive.
import { beforeAll, describe, expect, test } from "bun:test";

import {
	BanModel,
	mongoose,
	NotificationModel,
	SourceBansCommModel,
	StrikeModel,
} from "@hype/db";
import { makeUser, setupAdminDatabase } from "./admin.fixtures";
import {
	importSourceBansComms,
	type OldComm,
	readComm,
	undoSourceBansComms,
} from "./sourcebans-comms";

setupAdminDatabase();

const START = 1_600_000_000;
const HOUR = 3600;
const STEAM64_BASE = 76_561_197_960_265_728n;
const date = (seconds: number) => new Date(seconds * 1000);

const steam2 = (steamId: string) => {
	const account = BigInt(steamId) - STEAM64_BASE;
	return `STEAM_0:${account % 2n}:${account / 2n}`;
};

const row = (bid: number, over: Record<string, unknown> = {}) => ({
	adminIp: null,
	aid: 3,
	authid: "STEAM_0:1:20000000",
	bid,
	created: START,
	ends: START + HOUR,
	length: HOUR,
	name: "Old Name",
	RemovedBy: null,
	RemovedOn: null,
	RemoveType: null,
	reason: "mic spam",
	type: 1,
	ureason: null,
	...over,
});

const archive = () => mongoose.connection.collection("legacy_bans_comms");
const stored = () => SourceBansCommModel.find().sort({ sbppId: 1 }).lean();

describe("readComm", () => {
	const read = (over: Record<string, unknown>) =>
		readComm(row(1, over)) as OldComm;

	test("type 1 is a mute, 2 a gag, anything else is left out", () => {
		expect(read({}).type).toBe("mute");
		expect(read({ type: "2" }).type).toBe("gag");
		expect(readComm(row(1, { type: 3 }))).toBe("other-type");
	});

	test("length 0 is permanent; one that ran out was not lifted", () => {
		const forever = read({ ends: START, length: 0 });
		expect(forever.permanent).toBe(true);
		expect(forever.expiresAt).toBeUndefined();
		const ranOut = read({ RemovedOn: START + HOUR, RemoveType: "E" });
		expect(ranOut.revokedAt).toBeUndefined();
		expect(ranOut.expiresAt).toEqual(date(START + HOUR));
	});

	test("one that staff took back has the time it was lifted", () => {
		expect(read({ RemovedOn: START + 60, RemoveType: "U" }).revokedAt).toEqual(
			date(START + 60)
		);
		expect(read({ RemoveType: "D" }).revokedAt).toEqual(date(START));
	});

	test("a row without a player, a start or an end is left out", () => {
		expect(readComm(row(1, { authid: "STEAM_ID_LAN" }))).toBe("no-steamid");
		expect(readComm(row(1, { created: null }))).toBe("unreadable");
		expect(readComm(row(1, { ends: null }))).toBe("unreadable");
	});

	test("an address in a reason is taken out", () => {
		const reason = "ads for 192.0.2.7:27015, a.b@example.com";
		expect(read({ reason }).reason).toBe("ads for [removed]:27015, [removed]");
	});
});

describe("import and undo", () => {
	let player: Awaited<ReturnType<typeof makeUser>>;

	beforeAll(async () => {
		player = await makeUser();
		await archive().insertMany([
			row(1, { authid: steam2(player.steamId) }),
			row(2, {
				authid: steam2(player.steamId),
				ends: START,
				length: 0,
				type: 2,
				ureason: "said sorry",
			}),
			row(3, { authid: "" }),
		]);
	});

	test("a dry run counts and writes nothing", async () => {
		const dry = await importSourceBansComms({ write: false });
		expect(dry).toMatchObject({
			changed: 0,
			leftOut: { "no-steamid": 1, "other-type": 0, unreadable: 0 },
			new: 2,
			source: 3,
			unchanged: 0,
			written: 0,
		});
		expect(await stored()).toEqual([]);
	});

	test("a write copies the public fields and nothing else", async () => {
		expect((await importSourceBansComms({ write: true })).written).toBe(2);
		const [mute, gag] = await stored();
		expect<unknown>(mute).toEqual({
			_id: expect.anything(),
			createdAt: date(START),
			expiresAt: date(START + HOUR),
			permanent: false,
			reason: "mic spam",
			sbppId: 1,
			steamId: player.steamId,
			type: "mute",
		});
		expect<unknown>(gag).toEqual({
			_id: expect.anything(),
			createdAt: date(START),
			permanent: true,
			reason: "mic spam",
			sbppId: 2,
			steamId: player.steamId,
			type: "gag",
		});
	});

	test("nobody is banned, told or given a strike", async () => {
		expect(await BanModel.countDocuments()).toBe(0);
		expect(await NotificationModel.countDocuments()).toBe(0);
		expect(await StrikeModel.countDocuments()).toBe(0);
	});

	test("a second run changes nothing, a changed row is updated", async () => {
		const before = await stored();
		const again = await importSourceBansComms({ write: true });
		expect(again).toMatchObject({ new: 0, unchanged: 2, written: 0 });
		expect(await stored()).toEqual(before);

		await archive().updateOne({ bid: 1 }, { $set: { reason: "music" } });
		const update = await importSourceBansComms({ write: true });
		expect(update).toMatchObject({ changed: 1, new: 0, written: 1 });
		const after = await stored();
		expect(after.map((c) => c.reason)).toEqual(["music", "mic spam"]);
		expect(after.map((c) => c._id)).toEqual(before.map((c) => c._id));
	});

	test("the undo counts first, then empties the copy, not the archive", async () => {
		expect(await undoSourceBansComms({ write: false })).toBe(2);
		expect(await stored()).toHaveLength(2);
		expect(await undoSourceBansComms({ write: true })).toBe(2);
		expect(await stored()).toEqual([]);
		expect(await archive().countDocuments()).toBe(3);
	});
});
