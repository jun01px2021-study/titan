// Calls for players posted by the titan.tf bot (#1339). Nothing reaches Discord.
import { afterAll, beforeAll, expect, test } from "bun:test";

import {
	DiscordFeedPostModel,
	GameServerModel,
	HeartbeatSeedModel,
	mongoose,
	ServersConfigModel,
} from "@hype/db";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { recordHeartbeat } from "./game";
import { broadcastSeeds } from "./jobs";

const DB_URL = process.env.SERVERS_TEST_DATABASE_URL ?? SERVER_TEST_DB_URL;

const STEAM_A = "76561198000004321";

const HEARTBEAT = {
	bots: 0,
	connecting: 0,
	currentWave: 0,
	gameVersion: "8622567",
	hostname: "Titan.TF [SG] | Machine Attacks",
	locked: false,
	map: "pl_badwater",
	mission: "",
	playerList: [],
	players: 1,
	pluginVersion: "1.0.0",
	slots: 24,
	smVersion: "1.11",
	status: "",
	totalWaves: 0,
};

beforeAll(async () => {
	await mongoose.connect(DB_URL);
	await resetTestDatabase();
	await Promise.all(
		[DiscordFeedPostModel, HeartbeatSeedModel].map((m) => m.syncIndexes())
	);
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

test("as the titan.tf bot: pings the seed role, the webhook only when refused (#1339)", async () => {
	const webhook = "https://discord.com/api/webhooks/1/abc";
	const channelId = "223456789012345679";
	const roleId = "123456789012345678";
	await ServersConfigModel.create({
		key: "servers",
		seedRoleId: roleId,
		seedWebhookUrl: webhook,
	});
	const target = { channelId, kind: "bot" as const, token: "bot-token" };
	const calls: { body: Record<string, unknown>; url: string }[] = [];
	let botStatus = 200;
	const fetchImpl = ((url: string, init?: RequestInit) => {
		if (init?.method !== "POST") {
			return Promise.resolve(Response.json({ type: 0 }));
		}
		calls.push({ body: JSON.parse(String(init.body)), url });
		const status = url.startsWith(webhook) ? 200 : botStatus;
		return Promise.resolve(Response.json({ id: "42" }, { status }));
	}) as typeof fetch;
	const ask = async (address: string) => {
		const server = await GameServerModel.create({
			address,
			alias: address,
			countryId: "SG",
			flagId: "sg",
			region: "SEA",
		});
		await recordHeartbeat(server._id, HEARTBEAT);
		const seed = await HeartbeatSeedModel.create({
			serverId: server._id,
			steamId: STEAM_A,
		});
		return `seed:${String(seed._id)}`;
	};

	const first = await ask("sg.bot1:27015");
	expect(await broadcastSeeds({ fetchImpl, target })).toEqual({
		claimed: 1,
		sent: 1,
	});
	expect(calls).toHaveLength(1);
	expect(calls[0]?.url).toContain(`/channels/${channelId}/messages`);
	expect(calls[0]?.body.allowed_mentions).toEqual({ roles: [roleId] });
	expect(calls[0]?.body.content).toContain(`<@&${roleId}>`);
	expect(
		(await DiscordFeedPostModel.findOne({ key: first }).lean())?.state
	).toBe("sent");

	botStatus = 403;
	await ask("sg.bot2:27015");
	expect((await broadcastSeeds({ fetchImpl, target })).sent).toBe(1);
	expect(calls).toHaveLength(3);
	expect(calls[2]?.url).toStartWith(webhook);
});
