// Which SourceBans bans the restore (#600) puts back, which it leaves out and
// why, and when it refuses to write. No database.
import { describe, expect, test } from "bun:test";

import {
	type ArchiveBan,
	archiveSteamId,
	COUNTED_AT,
	type CurrentBan,
	EXPECTED,
	inForceRows,
	planRestore,
	type RestoreInput,
	refusals,
} from "./sourcebans-restore-plan";

const PLAYER = "76561198000000001";
const PLAYER_STEAM2 = "STEAM_0:1:19867136";
const LIFT = new Date("2026-12-14T04:27:46.312Z");
const NOW = new Date("2026-12-22T00:00:00Z");
const DAY = 86_400_000;

const copyOf = (over: Partial<ArchiveBan> = {}): ArchiveBan => ({
	adminSteamId: null,
	createdAt: new Date("2025-03-01T00:00:00Z"),
	expiresAt: null,
	lengthSeconds: 0,
	permanent: true,
	reason: "aimbot",
	sbppId: 7,
	steamId: PLAYER,
	...over,
});

const banOf = (over: Partial<CurrentBan> = {}): CurrentBan => ({
	id: "b7",
	revokedAt: LIFT,
	revokedById: null,
	sbppId: 7,
	steamId: PLAYER,
	...over,
});

const input = (over: Partial<RestoreInput> = {}): RestoreInput => ({
	archive: [copyOf()],
	bans: [banOf()],
	grantedAppeals: [],
	laterBans: [],
	now: NOW,
	savedBanIds: new Set(),
	staff: new Set(),
	...over,
});

const resultOf = (over: Partial<RestoreInput> = {}) =>
	planRestore(input(over))[0]?.result;

describe("rows in force in the copy", () => {
	const seconds = (iso: string) => Date.parse(iso) / 1000;
	const row = (over: Record<string, unknown> = {}) => ({
		aid: 3,
		authid: PLAYER_STEAM2,
		bid: 7,
		created: seconds("2025-03-01T00:00:00Z"),
		ends: seconds("2025-03-01T00:00:00Z"),
		length: 0,
		RemoveType: null,
		reason: "aimbot",
		...over,
	});
	const admins = new Map([[3, "76561198000000009"]]);

	test("a permanent row keeps its reason, start and moderator", () => {
		expect(inForceRows([row()], admins)).toEqual({
			bans: [copyOf({ adminSteamId: "76561198000000009" })],
			unreadable: 0,
		});
	});

	test("a timed row counts until its end, whatever the number type", () => {
		const later = new Date(COUNTED_AT.getTime() + DAY);
		const ends = Math.floor(later.getTime() / 1000);
		const { bans } = inForceRows(
			[
				row({ bid: 1, ends, length: 600 }),
				row({ bid: 2, ends: String(ends), length: "600" }),
				row({ bid: 3, ends: later, length: 600 }),
				row({ bid: 4, ends: seconds("2026-12-01T00:00:00Z"), length: 600 }),
			],
			admins
		);
		expect(bans.map((b) => b.sbppId)).toEqual([1, 2, 3]);
		expect(bans.every((b) => !b.permanent && b.lengthSeconds === 600)).toBe(
			true
		);
		expect(bans[0]?.expiresAt).toEqual(new Date(ends * 1000));
	});

	test("removed rows are out, rows without a start or an end are reported", () => {
		const read = inForceRows(
			[
				row({ RemoveType: "U" }),
				row({ created: null, RemoveType: "E" }),
				row({ created: null }),
				row({ ends: null, length: 600 }),
				row({ length: null }),
			],
			admins
		);
		expect(read).toEqual({ bans: [], unreadable: 3 });
	});

	test("an authid that names no player gives no SteamID", () => {
		expect(archiveSteamId(PLAYER_STEAM2)).toBe(PLAYER);
		expect(archiveSteamId("")).toBeNull();
		expect(archiveSteamId("STEAM_ID_PENDING")).toBeNull();
		expect(archiveSteamId(null)).toBeNull();
	});
});

describe("restore plan", () => {
	test("a ban lifted by the one write goes back", () => {
		expect(resultOf()).toBe("restore");
	});

	test("the window is that one second", () => {
		const at = (iso: string) =>
			resultOf({ bans: [banOf({ revokedAt: new Date(iso) })] });
		expect(at("2026-12-14T04:27:46.000Z")).toBe("restore");
		expect(at("2026-12-14T04:27:46.999Z")).toBe("restore");
		expect(at("2026-12-14T04:27:45.999Z")).toBe("lifted-earlier");
		expect(at("2026-12-14T04:27:47.000Z")).toBe("lifted-again");
	});

	test("a lift with a staff name stays", () => {
		expect(resultOf({ bans: [banOf({ revokedById: "staff" })] })).toBe(
			"lifted-again"
		);
	});

	test("a ban whose own end has passed stays lifted", () => {
		const timed = (end: number) => ({
			archive: [
				copyOf({
					expiresAt: new Date(end),
					lengthSeconds: 600,
					permanent: false,
				}),
			],
		});
		expect(resultOf(timed(NOW.getTime()))).toBe("expired");
		expect(resultOf(timed(NOW.getTime() + DAY))).toBe("restore");
	});

	test("a newer ban of the same player replaces it", () => {
		const createdAt = new Date("2026-12-16T00:00:00Z");
		expect(resultOf({ laterBans: [{ createdAt, steamId: PLAYER }] })).toBe(
			"replaced"
		);
		expect(
			resultOf({ laterBans: [{ createdAt, steamId: "76561198000000002" }] })
		).toBe("restore");
	});

	test("an appeal granted after the ban keeps it lifted, an older one does not", () => {
		const granted = (iso: string) =>
			resultOf({
				grantedAppeals: [{ decidedAt: new Date(iso), steamId: PLAYER }],
			});
		expect(granted("2026-12-17T00:00:00Z")).toBe("appeal-granted");
		expect(granted("2024-01-01T00:00:00Z")).toBe("restore");
	});

	test("staff are left for a human", () => {
		expect(resultOf({ staff: new Set([PLAYER]) })).toBe("staff");
	});

	test("a second run finds its own work done", () => {
		const bans = [banOf({ revokedAt: null })];
		expect(resultOf({ bans, savedBanIds: new Set(["b7"]) })).toBe("restored");
		expect(resultOf({ bans })).toBe("active");
	});

	test("a missing row or another player's row is a problem", () => {
		expect(resultOf({ bans: [] })).toBe("no-ban-row");
		expect(resultOf({ bans: [banOf({ steamId: "76561198000000002" })] })).toBe(
			"other-player"
		);
	});
});

describe("refusing to write", () => {
	const one = { permanent: 1, timed: 0 };

	test("the expected count passes, exclusions included", () => {
		expect(EXPECTED.permanent + EXPECTED.timed).toBe(94);
		expect(refusals(planRestore(input()), 0, one)).toEqual([]);
		const staff = planRestore(input({ staff: new Set([PLAYER]) }));
		expect(refusals(staff, 0, one)).toEqual([]);
	});

	test("another count, unreadable rows, problems and a second lift do not", () => {
		const plan = planRestore(input());
		expect(refusals(plan, 0)).toHaveLength(1);
		expect(refusals(plan, 2, one)).toHaveLength(1);
		expect(refusals(planRestore(input({ bans: [] })), 0, one)).toEqual([
			"1 bans with problem no-ban-row",
		]);
		const two = planRestore(
			input({
				archive: [copyOf(), copyOf({ sbppId: 8 })],
				bans: [
					banOf(),
					banOf({
						id: "b8",
						revokedAt: new Date(LIFT.getTime() + 1),
						sbppId: 8,
					}),
				],
			})
		);
		expect(refusals(two, 0, { permanent: 2, timed: 0 })).toEqual([
			"the bans were lifted by 2 writes, expected one",
		]);
	});
});
