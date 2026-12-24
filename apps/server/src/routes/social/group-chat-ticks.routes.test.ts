// HTTP checks of read ticks in guild and group chats (#1964): whose reading
// counts for a message, who hears of it live, the list of who read, and that
// nothing is kept about a reader who has ticks off.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import type { GroupMessageReads } from "@hype/contracts/group-chats";
import { GroupReadModel, mongoose } from "@hype/db";

import {
	add,
	block,
	type Card,
	call,
	guildOf,
	idsOf,
	joinGuild,
	lastAudience,
	list,
	type Player,
	player,
	read,
	refused,
	say,
	seen,
	send,
	setTicks,
	start,
	withTestDatabase,
} from "./group-chats-test-kit";

setDefaultTimeout(60_000);
withTestDatabase();

/** Ticks of the player's messages, oldest first; undefined: none is shown. */
const ticksOf = async (who: Player, chat: string) =>
	(await read(who, chat)).items
		.filter((row) => row.mine)
		.map((row) => row.readByAll)
		.reverse();

const readers = async (who: Player, chat: string, id: string) =>
	(
		await call<GroupMessageReads<Card>>(
			"GET",
			`/${chat}/messages/${id}/reads`,
			who
		)
	).items;

const readRows = (who: Player, chat: string) =>
	GroupReadModel.countDocuments({
		chatId: new mongoose.Types.ObjectId(chat),
		userId: who.userId,
	});

const three = () => Promise.all([player(), player(), player()]);

describe("read ticks", () => {
	test("turn when the last member read, and only then tell the sender", async () => {
		const [ana, ben, cleo] = await three();
		const { id } = await start(ana, [ben, cleo]);
		const message = await say(ana, id, "read me");
		expect(message.readByAll).toBe(false);

		await seen(ben, id, message.seq);
		expect(await ticksOf(ana, id)).toEqual([false]);
		expect(await lastAudience(id)).toEqual(idsOf(ben));
		await seen(cleo, id, message.seq);
		expect(await ticksOf(ana, id)).toEqual([true]);
		expect(await lastAudience(id)).toEqual(idsOf(ana, cleo));

		const items = await readers(ana, id, message.id);
		expect(items.map((reader) => reader.player.steamId)).toEqual([
			ben.steamId,
			cleo.steamId,
		]);
		expect(items.every((reader) => reader.at !== null)).toBe(true);
		// Only the sender sees any of it.
		const [row] = (await read(ben, id)).items;
		expect(row).not.toHaveProperty("readByAll");
		await refused(
			send("GET", `/group-chats/${id}/messages/${message.id}/reads`, ben),
			403,
			"NOT_ALLOWED"
		);
	});

	test("never go back, and never past the last message", async () => {
		const [ana, ben] = await three();
		const { id } = await start(ana, [ben]);
		const one = await say(ana, id, "one");
		const two = await say(ana, id, "two");
		await seen(ben, id, two.seq + 50);
		await seen(ben, id, one.seq);
		expect(await ticksOf(ana, id)).toEqual([true, true]);
		expect((await list(ben)).groups[0]?.unread).toBe(0);
		await say(ana, id, "three");
		expect(await ticksOf(ana, id)).toEqual([true, true, false]);
		expect((await list(ben)).groups[0]?.unread).toBe(1);
	});

	test("leave out a member with ticks off, and keep nothing about them", async () => {
		const [ana, ben, cleo] = await three();
		await setTicks(ben, false);
		const { id } = await start(ana, [ben, cleo]);
		const message = await say(ana, id, "hello");
		await seen(ben, id, message.seq);
		expect(await readRows(ben, id)).toBe(0);
		expect(await lastAudience(id)).toEqual(idsOf(ben));
		// Their own unread count is right all the same.
		expect((await read(ben, id)).unread).toBe(0);

		await seen(cleo, id, message.seq);
		expect(await ticksOf(ana, id)).toEqual([true]);
		const items = await readers(ana, id, message.id);
		expect(items.map((reader) => reader.player.steamId)).toEqual([
			cleo.steamId,
		]);
	});

	test("are not shown to a sender who has them off", async () => {
		const [ana, ben] = await three();
		const { id } = await start(ana, [ben]);
		await setTicks(ana, false);
		const message = await say(ana, id, "hello");
		expect(message).not.toHaveProperty("readByAll");
		await seen(ben, id, message.seq);
		expect(await lastAudience(id)).toEqual(idsOf(ben));
		expect(await ticksOf(ana, id)).toEqual([undefined]);
		await refused(
			send("GET", `/group-chats/${id}/messages/${message.id}/reads`, ana),
			403,
			"READ_TICKS_OFF"
		);
	});

	test("turned on again say nothing about earlier messages", async () => {
		const [ana, ben] = await three();
		const { id } = await start(ana, [ben]);
		await setTicks(ben, false);
		const early = await say(ana, id, "while off");
		await seen(ben, id, early.seq);
		await setTicks(ben, true);
		const late = await say(ana, id, "while on");
		await seen(ben, id, late.seq);
		// Nobody counts for the first one, so it has no tick to show.
		expect(await ticksOf(ana, id)).toEqual([undefined, true]);
		expect(await readers(ana, id, early.id)).toEqual([]);
	});

	test("do not wait for a member who joined later or left", async () => {
		const [ana, ben, cleo] = await three();
		const { id } = await start(ana, [ben]);
		const first = await say(ana, id, "first");
		await seen(ben, id, first.seq);
		await add(ana, id, [cleo]);
		expect(await ticksOf(ana, id)).toEqual([true]);
		const second = await say(ana, id, "second");
		await seen(ben, id, second.seq);
		expect(await ticksOf(ana, id)).toEqual([true, false]);
		await call("POST", `/${id}/leave`, cleo);
		expect(await ticksOf(ana, id)).toEqual([true, true]);
	});

	test("say nothing across a block, either way", async () => {
		const [ana, ben, cleo] = await three();
		const { id } = await start(ana, [ben, cleo]);
		const message = await say(ana, id, "hello");
		await block(ben, ana);
		await seen(ben, id, message.seq);
		expect(await lastAudience(id)).toEqual(idsOf(ben));
		await seen(cleo, id, message.seq);
		expect(await lastAudience(id)).toEqual(idsOf(ana, cleo));
		expect(await ticksOf(ana, id)).toEqual([true]);
		const items = await readers(ana, id, message.id);
		expect(items.map((reader) => reader.player.steamId)).toEqual([
			cleo.steamId,
		]);
	});

	test("in a guild wait for members who never opened the chat", async () => {
		const [owner, ben, cleo] = await three();
		const guild = await guildOf(owner);
		await joinGuild(guild.tag, ben);
		await joinGuild(guild.tag, cleo);
		const message = await say(owner, "guild", "read me");
		await seen(ben, "guild", message.seq);
		expect(await ticksOf(owner, "guild")).toEqual([false]);
		await seen(cleo, "guild", message.seq);
		expect(await ticksOf(owner, "guild")).toEqual([true]);
		expect(await lastAudience(guild.id)).toEqual(idsOf(owner, cleo));
	});
});
