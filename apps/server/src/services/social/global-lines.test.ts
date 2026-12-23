// The all-server chat line (#163): which moments go to every game server, one
// waiting list for all of them (rarest first, one every half minute, repeats
// joined, old ones dropped), the player's own switches, and which finds it
// names. The words and colours: ./global-line-text.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	GameServerModel,
	GlobalLineModel,
	mongoose,
	PostModel,
	ProfileModel,
	RconCommandModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { makeItem, makeUser, setupTestDb } from "../commerce/test-helpers";
import { recordDrops } from "../inventory/item-drops";
import type { ItemCause } from "../inventory/item-history";
import {
	LINE_GAP_MS,
	PLAYER_GAP_MS,
	sendGlobalLine,
} from "./global-line-sender";
import { LINE_MAX_AGE_MS, queueGlobalLine } from "./global-lines";
import { shareCoinflipWin, shareLevelUp, shareRebirth } from "./moment-events";
import { shareFinds } from "./moment-finds";
import { publishSystemPost } from "./system-posts";

setupTestDb("global-lines");
beforeEach(async () => {
	await Promise.all([
		GameServerModel.deleteMany({}),
		GlobalLineModel.deleteMany({}),
		PostModel.deleteMany({}),
		RconCommandModel.deleteMany({}),
	]);
	await GameServerModel.create({ address: "203.0.113.30:27015" });
});

const REBORN = { boost: 1.5, chests: 1, from: 0, to: 1 };
const FOUND = {
	how: "drop",
	items: [{ name: "Team Captain", quality: "Legendary" }],
	total: 1,
};
const steamIdOf = async (userId: mongoose.Types.ObjectId) =>
	(await ProfileModel.findOne({ userId }).lean())?.steamId ?? "";
const sentLines = async () =>
	(await RconCommandModel.find().sort({ _id: 1 }).lean()).map(
		({ command }) => command
	);

describe("the waiting list", () => {
	test("the rarest goes first, one every half minute", async () => {
		const [ana, bo] = [await makeUser(), await makeUser()];
		await shareCoinflipWin(ana, { number: 7, valueCents: 64_000 }, {});
		await shareRebirth(bo, REBORN, {});
		const now = new Date();
		const next = new Date(now.getTime() + LINE_GAP_MS);
		expect(await sendGlobalLine(now)).toEqual({
			nextAt: next,
			sent: "rebirth",
		});
		expect(await sendGlobalLine(new Date(now.getTime() + 1000))).toEqual({
			nextAt: next,
			sent: null,
		});
		expect((await sendGlobalLine(next)).sent).toBe("coinflip_win");
		expect(await sentLines()).toHaveLength(2);
		const later = new Date(next.getTime() + LINE_GAP_MS);
		expect(await sendGlobalLine(later)).toEqual({ nextAt: null, sent: null });
	});

	test("repeats of one player join one line, and wait after one was sent", async () => {
		const ana = await makeUser();
		const win = (number: number) =>
			shareCoinflipWin(ana, { number, valueCents: 10_000 }, {});
		await win(1);
		await win(2);
		expect(await GlobalLineModel.find().lean()).toMatchObject([
			{ payload: { valueCents: 20_000, wins: 2 } },
		]);
		const now = new Date();
		expect((await sendGlobalLine(now)).sent).toBe("coinflip_win");
		await win(3);
		const soon = new Date(now.getTime() + LINE_GAP_MS);
		expect((await sendGlobalLine(soon)).sent).toBeNull();
		const later = new Date(now.getTime() + PLAYER_GAP_MS);
		expect((await sendGlobalLine(later)).sent).toBe("coinflip_win");
	});

	test("old news is dropped, queued late or not sent in time", async () => {
		const ana = await makeUser();
		const old = new Date(Date.now() - LINE_MAX_AGE_MS - 1000);
		await shareRebirth(ana, REBORN, { now: old });
		expect(await GlobalLineModel.countDocuments()).toBe(0);
		await shareRebirth(ana, REBORN, {});
		const late = new Date(Date.now() + LINE_MAX_AGE_MS + 1000);
		expect(await sendGlobalLine(late)).toEqual({ nextAt: null, sent: null });
		expect(await GlobalLineModel.countDocuments()).toBe(0);
	});
});

describe("what is told", () => {
	test("only what every server should hear about", async () => {
		const ana = await makeUser();
		await shareLevelUp(ana, { from: 24, rebirths: 0, to: 25 }, {});
		await queueGlobalLine("plus_donation", { amountCents: 500, months: 1 });
		await queueGlobalLine("rare_drop", {
			...FOUND,
			items: [{ name: "Hat", quality: "Rare" }],
		});
		await publishSystemPost("secret_santa", { year: 2026 });
		expect(await GlobalLineModel.countDocuments()).toBe(0);
		await shareLevelUp(ana, { from: 99, rebirths: 0, to: 100 }, {});
		expect(await GlobalLineModel.countDocuments()).toBe(1);
	});

	test("what was paid is never kept", async () => {
		await queueGlobalLine("plus_donation", {
			amountCents: 5000,
			currency: "USD",
			months: 12,
		});
		const [line] = await GlobalLineModel.find().lean();
		expect(line?.payload).toEqual({ months: 12 });
	});

	test("a switch or a private profile keeps it back, also while it waits", async () => {
		const off = await makeUser({}, { settings: { feedRebirths: false } });
		await shareRebirth(off, REBORN, {});
		expect(await GlobalLineModel.countDocuments()).toBe(0);
		const ana = await makeUser();
		await shareRebirth(ana, REBORN, {});
		await ProfileModel.updateOne(
			{ userId: ana },
			{ $set: { "settings.privateProfile": true } }
		);
		expect((await sendGlobalLine()).sent).toBeNull();
		expect(await sentLines()).toEqual([]);
		expect(await GlobalLineModel.countDocuments()).toBe(0);
	});

	test("both players of a wedding are asked", async () => {
		const [ana, bo] = [
			await makeUser(),
			await makeUser({}, { settings: { privateProfile: true } }),
		];
		await queueGlobalLine(
			"marriage",
			{ accepterName: "Bo", proposerName: "Ana" },
			{ others: [await steamIdOf(bo)], steamId: await steamIdOf(ana) }
		);
		expect((await sendGlobalLine()).sent).toBeNull();
	});
});

describe("finds", () => {
	const find = async (userId: mongoose.Types.ObjectId, fields: object) => ({
		itemId: await makeItem({ quality: "Legendary", ...fields }),
		quality: "Legendary",
		quantity: 1,
		userId,
	});

	test("a supply fragment is told in the Legendary colour", async () => {
		const ana = await makeUser({}, { name: "Ana" });
		const drop = await find(ana, {
			function: "Chest_SupplyDrop_Fragment",
			name: "Supply Drop Fragment",
		});
		await shareFinds("drop", [drop], {});
		expect(await PostModel.countDocuments({ kind: "rare_drop" })).toBe(1);
		expect((await sendGlobalLine()).sent).toBe("rare_drop");
		expect(await sentLines()).toEqual([
			"sm_ga_chat {#FFFFFF}Ana{#FFFFFF} has found: {#DB9E1C}Supply Drop Fragment",
		]);
	});

	test("the player's own Titan+ tag and an item in one line", async () => {
		const ana = await makeUser(
			{},
			{ customTitle: "Boss", customTitleColor: "FF66AA", name: "Ana" }
		);
		await shareFinds("unbox", [await find(ana, { name: "Team Captain" })], {});
		await sendGlobalLine();
		expect(await sentLines()).toEqual([
			"sm_ga_chat {#FF66AA}Boss\u00A0{#FFFFFF}Ana{#FFFFFF} has unboxed: {#DB9E1C}Team Captain",
		]);
	});
});

describe("one line per drop", () => {
	const HERE = new mongoose.Types.ObjectId();
	const THERE = new mongoose.Types.ObjectId();
	beforeEach(async () => {
		await GameServerModel.deleteMany({});
		await GameServerModel.insertMany([
			{ _id: HERE, address: "203.0.113.31:27015" },
			{ _id: THERE, address: "203.0.113.32:27015" },
		]);
	});

	const on = (id: mongoose.Types.ObjectId) => ({
		id,
		map: "mvm_decoy",
		name: "Titan Test",
	});
	const drop = async (
		userId: mongoose.Types.ObjectId,
		name: string,
		cause: ItemCause
	) => {
		const itemId = await makeItem({ name, quality: "Legendary" });
		const steamId = await steamIdOf(userId);
		await withTransaction((session) =>
			recordDrops(
				[{ itemId, quantity: 1, serials: [], steamId, userId }],
				cause,
				session
			)
		);
	};
	/** Which servers got a line, and its words without the colours. */
	const heard = async () =>
		(await RconCommandModel.find().sort({ _id: 1 }).lean()).map(
			({ command, serverId }) => [
				String(serverId) === String(HERE) ? "here" : "there",
				command.replace(/^sm_ga_chat |\{#[0-9A-F]{6}\}/g, ""),
			]
		);

	const cases: [string, ItemCause, string[]][] = [
		["a drop", { activity: "loot", origin: "drop" }, ["there"]],
		["a chest opened in game", { origin: "chest" }, ["there"]],
		[
			"a stack of chests",
			{ activity: "stack-of-chests", origin: "drop" },
			["there"],
		],
		// Its own server prints nothing, so it needs the line too.
		[
			"a robot's head",
			{ activity: "robot-head-giant", origin: "drop" },
			["here", "there"],
		],
	];
	for (const [what, cause, servers] of cases) {
		test(`${what}: the line goes to ${servers.join(" and ")}`, async () => {
			const ana = await makeUser({}, { name: "Ana" });
			await drop(ana, "Pan", { ...cause, server: on(HERE) });
			expect((await sendGlobalLine()).sent).toBe("rare_drop");
			const verb = cause.origin === "chest" ? "unboxed" : "found";
			expect((await heard()).sort()).toEqual(
				servers.map((server) => [server, `Ana has ${verb}: Pan`])
			);
		});
	}

	test("a chest opened on the website is told on every server", async () => {
		const ana = await makeUser({}, { name: "Ana" });
		await drop(ana, "Pan", { origin: "chest", server: null });
		await sendGlobalLine();
		expect((await heard()).map(([server]) => server).sort()).toEqual([
			"here",
			"there",
		]);
	});

	test("drops join one line only when the same server said them", async () => {
		const ana = await makeUser({}, { name: "Ana" });
		const loot = { activity: "loot", origin: "drop" } as const;
		await drop(ana, "Pan", { ...loot, server: on(HERE) });
		await drop(ana, "Hat", { ...loot, server: on(HERE) });
		await drop(ana, "Cap", { ...loot, server: on(THERE) });
		expect(await GlobalLineModel.countDocuments()).toBe(2);
		const now = new Date();
		await sendGlobalLine(now);
		await sendGlobalLine(new Date(now.getTime() + PLAYER_GAP_MS));
		expect(await heard()).toEqual([
			["there", "Ana has found: Hat and Pan"],
			["here", "Ana has found: Cap"],
		]);
	});
});
