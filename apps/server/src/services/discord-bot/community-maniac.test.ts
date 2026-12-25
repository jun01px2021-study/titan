// The Discord roles of the Maniac titles (#779), through the real app and a
// test database: a role for each title held, only for a member who shares and
// has no private profile, gone when the title is. community.test.ts covers
// the other roles.
import { describe, expect, test } from "bun:test";

import { SERVER_TEST_DB_URL } from "../../testing/db";
import { bootBotApi, ID, TOKEN_HASHES } from "./test-helpers";

const ROLE = { orange: "900000000000000011", scout: "900000000000000012" };

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.DISCORD_BOT_API_TOKEN_SHA256 = TOKEN_HASHES;
process.env.DISCORD_ROLE_RULES = `maniac:orange=${ROLE.orange}, maniac:scout=${ROLE.scout}`;
process.env.DISCORD_ACTIVITY_CREDITS = "";

const { call, userIds } = await bootBotApi();
const { TitleGrantModel } = await import("@hype/db");
const { parseRoleRules } = await import("./community-settings");
const { checkRolesOfUserNow } = await import("./role-nudge");

interface Due {
	managed: string[];
	members: { discordId: string; roles: string[] }[];
}

const due = async () =>
	(await call("/roles/due", { body: {}, method: "POST" }))
		.body as unknown as Due;
const rolesOf = async (discordId: string) =>
	(await due()).members.find((m) => m.discordId === discordId)?.roles;

const keyOf = (title: string) => `leaderboard.maniac.${title}`;
const hold = (name: keyof typeof userIds, title: string) =>
	TitleGrantModel.create({
		grantedAt: new Date(),
		key: keyOf(title),
		source: "titles-maniac",
		userId: userIds[name],
	});

describe("the Maniac roles", () => {
	test("go to members who share, a role for each title", async () => {
		await hold("Alpha", "orange");
		await hold("Bravo", "orange");
		await hold("Bravo", "scout");
		// No rule names this one.
		await hold("Bravo", "mvm");
		await hold("Hidden", "scout");
		const { managed, members } = await due();
		expect([...managed].sort()).toEqual([ROLE.orange, ROLE.scout]);
		const byId = new Map(members.map((m) => [m.discordId, m.roles]));
		// Alpha never turned sharing on, so the bot does not look at them.
		expect(byId.has(ID.alpha)).toBe(false);
		expect(byId.get(ID.bravo)).toEqual([ROLE.orange, ROLE.scout]);
		// Shares, but the profile is private.
		expect(byId.get(ID.hidden)).toEqual([]);
	});

	test("go when the title does", async () => {
		await TitleGrantModel.updateOne(
			{ key: keyOf("orange"), userId: userIds.Bravo },
			{ $set: { removedAt: new Date() } }
		);
		await checkRolesOfUserNow(userIds.Bravo);
		expect(await rolesOf(ID.bravo)).toEqual([ROLE.scout]);
	});
});

test("a rule for a title that does not exist is refused", () => {
	const answer = parseRoleRules(`maniac:nobody=${ROLE.orange}`);
	expect(answer).toHaveProperty("problem");
	// The problem is logged: it never repeats the setting.
	expect(JSON.stringify(answer)).not.toContain(ROLE.orange);
});
