// Shared setup of the guild and group chat HTTP tests (#1964): the routes on
// a small app, players, guilds, and one helper per thing a player does. Each
// test file calls `withTestDatabase()` once.
import { afterAll, beforeAll, expect } from "bun:test";
import type {
	GroupChat,
	GroupChatList,
	GroupChatMembers,
	GroupPlayersAdded,
	SentGroupMessage,
} from "@hype/contracts/group-chats";
import { GUILD_COLORS, GUILD_EMBLEMS } from "@hype/contracts/guilds-limits";
import {
	GroupChatMemberModel,
	GroupChatModel,
	GroupInviteModel,
	GroupMessageModel,
	GroupReadModel,
	GroupSignalModel,
	GuildMemberModel,
	GuildModel,
	mongoose,
	NotificationModel,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { Hono } from "hono";

import type { AppEnv } from "../../lib/http";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
const { onError } = await import("../../lib/http");
const { blockRoutes } = await import("./blocks");
const { groupChatRoutes } = await import("./group-chats");
const { savePlayerSettings } = await import(
	"../../services/core/player-settings"
);
const { addMember, loadGuildByTag } = await import(
	"../../services/guilds/guards"
);
export const { player } = await import("../../services/farm/test-helpers");

export type Player = Awaited<ReturnType<typeof player>>;
export type Method = "DELETE" | "GET" | "PATCH" | "POST" | "PUT";
export interface Card {
	steamId: string;
}

const app = new Hono<AppEnv>();
app.use(async (c, next) => {
	c.set("user", {
		banned: c.req.header("x-test-banned") === "1",
		id: c.req.header("x-test-user"),
		role: c.req.header("x-test-role") ?? "user",
	} as unknown as NonNullable<AppEnv["Variables"]["user"]>);
	await next();
});
app.route("/api/social/blocks", blockRoutes);
app.route("/api/social/group-chats", groupChatRoutes);
app.onError(onError);

export function withTestDatabase() {
	beforeAll(async () => {
		if (mongoose.connection.readyState !== 1) {
			await mongoose.connect(SERVER_TEST_DB_URL);
		}
		await resetTestDatabase();
		await Promise.all([
			GroupChatMemberModel.init(),
			GroupChatModel.init(),
			GroupInviteModel.init(),
			GroupMessageModel.init(),
			GroupReadModel.init(),
			GroupSignalModel.init(),
			GuildMemberModel.init(),
			GuildModel.init(),
			NotificationModel.init(),
		]);
	});
	afterAll(async () => {
		await clearTestDatabase();
		await mongoose.disconnect();
	});
}

/** A request under /api/social; writes carry a fresh Idempotency-Key. */
export function send(
	method: Method,
	path: string,
	user: Player,
	body: unknown = {},
	as: { banned?: boolean; key?: string; role?: string } = {}
) {
	return app.request(`/api/social${path}`, {
		body: method === "GET" ? undefined : JSON.stringify(body),
		headers: {
			"content-type": "application/json",
			"idempotency-key": as.key ?? crypto.randomUUID(),
			"x-test-banned": as.banned ? "1" : "0",
			"x-test-role": as.role ?? "user",
			"x-test-user": user.id,
		},
		method,
	});
}

/** The same, for a request that has to work. */
export async function call<T>(
	method: Method,
	path: string,
	user: Player,
	body?: unknown
): Promise<T> {
	const res = await send(method, `/group-chats${path}`, user, body);
	expect(res.status).toBeLessThan(300);
	return (await res.json()) as T;
}

export async function refused(
	answer: Response | Promise<Response>,
	status: number,
	code: string
) {
	const res = await answer;
	const body = (await res.json()) as { error?: { code: string } };
	expect({ code: body.error?.code, status: res.status }).toEqual({
		code,
		status,
	});
}

export const start = (owner: Player, others: readonly Player[]) =>
	call<GroupPlayersAdded>("POST", "", owner, {
		name: "Night crew",
		players: others.map((who) => who.steamId),
	});

export const add = (owner: Player, chat: string, others: readonly Player[]) =>
	call<GroupPlayersAdded>("POST", `/${chat}/members`, owner, {
		players: others.map((who) => who.steamId),
	});

export const say = (who: Player, chat: string, text: string) =>
	call<SentGroupMessage<Card>>("POST", `/${chat}/messages`, who, { text });

export const read = (who: Player, chat: string) =>
	call<GroupChat<Card>>("GET", `/${chat}`, who);

/** What a player reads in a chat, oldest first. */
export const textsOf = async (who: Player, chat: string) =>
	(await read(who, chat)).items.map((row) => row.text).reverse();

export const list = (who: Player) => call<GroupChatList<Card>>("GET", "", who);

export const membersOf = (who: Player, chat: string) =>
	call<GroupChatMembers<Card>>("GET", `/${chat}/members`, who);

export const seen = (who: Player, chat: string, seq: number) =>
	call("PUT", `/${chat}/read`, who, { seq });

export async function block(who: Player, other: Player, blocked = true) {
	const res = await send("PUT", `/blocks/${other.steamId}`, who, { blocked });
	expect(res.status).toBe(200);
}

/** Everything a member can ask of a chat, with bodies that are fine. */
export const everyRequest = (
	chat: string,
	messageId: string,
	other: Player
): [method: Method, path: string, body?: unknown][] => [
	["GET", `/${chat}`],
	["GET", `/${chat}/members`],
	["GET", `/${chat}/typing`],
	["GET", `/${chat}/messages/${messageId}/reads`],
	["PATCH", `/${chat}`, { name: "Mine now" }],
	["POST", `/${chat}/messages`, { text: "let me in" }],
	["DELETE", `/${chat}/messages/${messageId}`],
	["PUT", `/${chat}/read`, { seq: 1 }],
	["POST", `/${chat}/typing`],
	["POST", `/${chat}/members`, { players: [other.steamId] }],
	["DELETE", `/${chat}/members/${other.steamId}`],
	["PUT", `/${chat}/members/${other.steamId}/silenced`, { silenced: true }],
	["POST", `/${chat}/leave`],
	["PUT", `/${chat}/muted`, { muted: true }],
	["POST", `/${chat}/invite/accept`],
	["POST", `/${chat}/invite/decline`],
];

/** Every request about the chat answers as if it did not exist. */
export async function shutOut(
	who: Player,
	requests: ReturnType<typeof everyRequest>,
	role = "user"
) {
	for (const [method, path, body] of requests) {
		// biome-ignore lint/performance/noAwaitInLoops: the first that lets them in is named
		const res = await send(method, `/group-chats${path}`, who, body, { role });
		const { error } = (await res.json()) as { error?: { code: string } };
		expect([method, path, res.status, error?.code]).toEqual([
			method,
			path,
			404,
			"CHAT_NOT_FOUND",
		]);
	}
}

/** Who the last change of a chat was sent to live, as sorted user ids. */
export async function lastAudience(chat: string): Promise<string[]> {
	const signal = await GroupSignalModel.findOne({
		chatId: new mongoose.Types.ObjectId(chat),
		kind: "changed",
	})
		.sort({ _id: -1 })
		.orFail()
		.lean();
	return signal.audience.map(String).sort();
}

export const idsOf = (...who: readonly Player[]) =>
	who.map((one) => one.id).sort();

export async function setTicks(who: Player, readTicks: boolean) {
	const profile = await ProfileModel.findOne({ userId: who.userId }, { _id: 1 })
		.orFail()
		.lean();
	await savePlayerSettings(profile._id, { readTicks });
}

/** Lets nobody write to this player, so a group has to ask them. */
export const askFirst = (who: Player) =>
	ProfileModel.updateOne(
		{ userId: who.userId },
		{ $set: { "settings.privateMessages": "nobody" } }
	);

let guilds = 0;

/** A guild of `owner`; the others come in with `joinGuild`. */
export async function guildOf(owner: Player) {
	guilds += 1;
	const name = `Chat squad ${guilds}`;
	const tag = `C${guilds}`;
	const guild = await GuildModel.create({
		color: GUILD_COLORS[0],
		emblem: GUILD_EMBLEMS[0],
		memberCount: 1,
		name,
		nameKey: name.toLowerCase(),
		ownerId: owner.userId,
		tag,
	});
	await GuildMemberModel.create({
		guildId: guild._id,
		rank: "owner",
		steamId: owner.steamId,
		userId: owner.userId,
	});
	return { id: String(guild._id), tag };
}

export async function joinGuild(
	tag: string,
	who: Player,
	rank: "member" | "officer" = "member"
) {
	await withTransaction(async (session) => {
		const guild = await loadGuildByTag(tag, session);
		await addMember(guild, who, rank, session);
	});
}

export const guildActor = (who: Player) => ({
	id: who.id,
	name: `player ${who.steamId.slice(-4)}`,
	steamId: who.steamId,
});
