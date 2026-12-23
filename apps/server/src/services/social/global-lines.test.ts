// The all-server chat line (#163): which moments go to every game server, one
// waiting list for all of them (rarest first, one every half minute, repeats
// joined, old ones dropped), the player's own switches, and the words.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	GameServerModel,
	GlobalLineModel,
	type mongoose,
	PostModel,
	ProfileModel,
	RconCommandModel,
} from "@hype/db";

import { makeUser, setupTestDb } from "../commerce/test-helpers";
import {
	globalLineText,
	LINE_GAP_MS,
	PLAYER_GAP_MS,
	sendGlobalLine,
} from "./global-line-sender";
import { LINE_MAX_AGE_MS, queueGlobalLine } from "./global-lines";
import { shareCoinflipWin, shareLevelUp, shareRebirth } from "./moment-events";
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

describe("the words", () => {
	const chat = (kind: string, payload: unknown, name = "Ana") =>
		globalLineText({ kind, payload }, name)?.chat;

	test("the post's own, with the name in pink", () => {
		expect(chat("rebirth", { ...REBORN, credits: 1.2, to: 5 })).toBe(
			"{titanwhite}{titanpink}Ana{titanwhite} was reborn 5 times. {titanblue}Now Rebirth 5, earning 1.5x career XP and 1.2x credits."
		);
		expect(chat("rare_drop", FOUND)).toBe(
			"{titanwhite}{titanpink}Ana{titanwhite} found Team Captain. {titanblue}Legendary quality."
		);
		expect(chat("safe_unlocked", { safeNumber: 3, winnerName: "Bo" })).toBe(
			"{titanwhite}The 3rd safe was unlocked by {titanpink}Bo{titanwhite}. {titanblue}The safe has been cracked."
		);
		expect(
			globalLineText({ kind: "plus_donation", payload: { months: 3 } }, "Ana")
				?.center
		).toBe("Ana is supporting Titan with 3 months of Titan+!");
	});

	test("a name cannot end the command or colour the line", () => {
		const line = chat("rebirth", REBORN, 'Evil"; {titanred}quit;') ?? "";
		expect(line).not.toContain(";");
		expect(line).not.toContain('"');
		expect(line).not.toContain("{titanred}");
		expect(chat("rebirth", REBORN, " ")).toContain("Someone");
	});

	test("a line too long for the chat keeps its first half", () => {
		const items = [{ name: "x".repeat(300), quality: "Legendary" }];
		const many = chat("rare_drop", {
			how: "drop",
			items: [...items, ...items],
			total: 2,
		});
		expect(many).toBe(
			"{titanwhite}{titanpink}Ana{titanwhite} found 2 rare items."
		);
	});
});
