// The Maniac roles the bot makes itself (#779), through the real app and a
// test database: nothing while the titles are off, a role asked for only when
// somebody may have it, its id kept, given like any other role, and not made
// again once deleted. Discord is never called. The bot's side is in
// apps/discord-bot/test/maniac-roles.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";

import { SERVER_TEST_DB_URL } from "../../testing/db";
import { bootBotApi, ID, TOKEN_HASHES } from "./test-helpers";

const PLUS = "900000000000000021";
const OWN_ORANGE = "900000000000000022";
const MADE = "900000000000000023";
const OTHER = "900000000000000024";
const DAY = 24 * 60 * 60_000;

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.DISCORD_BOT_API_TOKEN_SHA256 = TOKEN_HASHES;
process.env.DISCORD_ROLE_RULES = `plus=${PLUS},maniac:orange=${OWN_ORANGE}`;
process.env.DISCORD_ACTIVITY_CREDITS = "";

const { call, userIds } = await bootBotApi();
const {
	DiscordManiacRoleModel,
	DiscordRoleStateModel,
	ManiacSettingsModel,
	mongoose,
	TitleGrantModel,
} = await import("@hype/db");
const { MANIAC_DEFAULTS } = await import("@hype/contracts/maniac");
const { saveManiacSettings } = await import("../titles/maniac-settings");

interface Due {
	managed: string[];
	maniac?: {
		check: { roleId: string; title: string }[];
		make: { color: number; name: string; since: number; title: string }[];
	};
	members: { discordId: string; roles: string[] }[];
}

const post = (path: string, body: unknown) =>
	call(path, { body, method: "POST" });
const due = async () => (await post("/roles/due", {})).body as unknown as Due;
const report = (roleId: string, state: string, title = "scout") =>
	post("/roles/maniac", { roleId, state, title });

const switchTitles = (enabled: boolean) =>
	saveManiacSettings(
		{ id: new mongoose.Types.ObjectId(), name: "admin" },
		{ ...MANIAC_DEFAULTS, enabled, reason: "Testing the roles" }
	);

const hold = (name: keyof typeof userIds, title: string) =>
	TitleGrantModel.create({
		grantedAt: new Date(),
		key: `leaderboard.maniac.${title}`,
		source: "titles-maniac",
		userId: userIds[name],
	});

beforeEach(async () => {
	await Promise.all([
		DiscordManiacRoleModel.deleteMany({}),
		DiscordRoleStateModel.deleteMany({}),
		ManiacSettingsModel.deleteMany({}),
		TitleGrantModel.deleteMany({}),
	]);
});

describe("which roles are asked for", () => {
	test("none while the titles are off, as they ship", async () => {
		await hold("Bravo", "scout");
		const answer = await due();
		expect(answer).not.toHaveProperty("maniac");
		expect([...answer.managed].sort()).toEqual([PLUS, OWN_ORANGE]);
		expect(await DiscordManiacRoleModel.countDocuments()).toBe(0);
	});

	test("only titles held by somebody who may have the role", async () => {
		await switchTitles(true);
		// Alpha does not share, Hidden is private, orange has its own rule.
		await hold("Alpha", "mvm");
		await hold("Hidden", "medic");
		await hold("Bravo", "orange");
		expect(await due()).not.toHaveProperty("maniac");

		const before = Date.now();
		await hold("Bravo", "scout");
		const { maniac } = await due();
		expect(maniac).toEqual({
			check: [],
			make: [
				{
					color: 0xff_6a_3d,
					name: "Scout Maniac",
					since: expect.any(Number),
					title: "scout",
				},
			],
		});
		// Asked again until it is reported, with the time it was first asked for.
		expect(maniac?.make[0]?.since).toBeGreaterThanOrEqual(before);
		expect((await due()).maniac).toEqual(maniac);
	});
});

describe("a role the bot made", () => {
	beforeEach(async () => {
		await switchTitles(true);
		await hold("Bravo", "scout");
		await due();
	});

	test("is kept once, given, and taken with the title", async () => {
		await DiscordRoleStateModel.updateOne(
			{ discordId: ID.bravo },
			{ $set: { nextAt: new Date(Date.now() + DAY) } }
		);
		expect<unknown>((await report(MADE, "made")).body).toEqual({
			enabled: true,
		});
		// A second report cannot put another role in its place.
		await report(OTHER, "made");
		const answer = await due();
		expect(answer).not.toHaveProperty("maniac");
		expect(answer.managed).toContain(MADE);
		expect(answer.managed).not.toContain(OTHER);
		// The holder is looked at again at once.
		expect(answer.members).toContainEqual({
			discordId: ID.bravo,
			roles: [MADE],
		});

		await TitleGrantModel.updateMany({}, { $set: { removedAt: new Date() } });
		expect((await due()).members).toContainEqual({
			discordId: ID.bravo,
			roles: [],
		});
	});

	test("an id nobody asked for is not taken", async () => {
		await report(MADE, "made", "sniper");
		await report(MADE, "made", "nonsense");
		expect(await DiscordManiacRoleModel.countDocuments({ roleId: MADE })).toBe(
			0
		);
		expect((await due()).managed).not.toContain(MADE);
	});

	test("is looked for once a day", async () => {
		await report(MADE, "made");
		await DiscordManiacRoleModel.updateOne(
			{ roleId: MADE },
			{ $set: { checkedAt: new Date(Date.now() - DAY - 1000) } }
		);
		expect((await due()).maniac).toEqual({
			check: [{ roleId: MADE, title: "scout" }],
			make: [],
		});
		await report(MADE, "kept");
		expect(await due()).not.toHaveProperty("maniac");
	});

	test("deleted in Discord, it is not given or made again", async () => {
		await report(MADE, "made");
		// Only the role itself counts as gone, not another id.
		await report(OTHER, "gone");
		expect((await due()).managed).toContain(MADE);
		await report(MADE, "gone");
		const answer = await due();
		expect(answer.managed).not.toContain(MADE);
		expect(answer).not.toHaveProperty("maniac");
	});

	test("switched off, no new role is made and this one stays", async () => {
		await report(MADE, "made");
		await switchTitles(false);
		await hold("Bravo", "medic");
		const answer = await due();
		expect(answer).not.toHaveProperty("maniac");
		expect(answer.managed).toContain(MADE);
	});
});
