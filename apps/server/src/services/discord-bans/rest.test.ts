// The community Discord's bans through the titan.tf bot (#1361): when the
// sync is on, and the requests it makes. Nothing reaches Discord: every
// request is a fake.
import { describe, expect, test } from "bun:test";

import { DISCORD_API } from "../discord-feeds/bot";
import {
	auditReason,
	type BanSyncConfig,
	banOnDiscord,
	banSyncConfig,
	DiscordBanError,
	listBans,
	MEMBER_BAN_ADD,
	readBan,
	recentBanAudit,
	unbanOnDiscord,
} from "./rest";

const GUILD = "200000000000000001";
const TOKEN = "bot.token-1";

interface Call {
	headers: Record<string, string>;
	method: string;
	url: string;
}

function fakeDiscord(...answers: Response[]) {
	const calls: Call[] = [];
	const fetchImpl = (url: string, init: RequestInit) => {
		calls.push({
			headers: { ...(init.headers as Record<string, string>) },
			method: String(init.method),
			url,
		});
		return Promise.resolve(
			answers.shift() ?? new Response(null, { status: 204 })
		);
	};
	const config: BanSyncConfig = {
		fetch: fetchImpl,
		guildId: GUILD,
		token: TOKEN,
	};
	return { calls, config };
}

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		headers: { "content-type": "application/json" },
		status,
	});

const banOf = (id: string, reason: string | null = null) => ({
	reason,
	user: { id },
});

describe("banSyncConfig", () => {
	test("off without the token or the server", () => {
		expect(banSyncConfig({}, null)).toBeNull();
		expect(banSyncConfig({ DISCORD_BOT_TOKEN: TOKEN }, null)).toBeNull();
		expect(
			banSyncConfig({ DISCORD_COMMUNITY_GUILD_ID: GUILD }, null)
		).toBeNull();
		expect(
			banSyncConfig(
				{ DISCORD_BOT_TOKEN: TOKEN, DISCORD_GUILD_ID: "nope" },
				null
			)
		).toBeNull();
	});

	test("on with both; the community server wins", () => {
		expect(
			banSyncConfig(
				{
					DISCORD_BOT_TOKEN: TOKEN,
					DISCORD_COMMUNITY_GUILD_ID: GUILD,
					DISCORD_GUILD_ID: "300000000000000001",
				},
				null
			)
		).toEqual({ guildId: GUILD, token: TOKEN });
		expect(banSyncConfig({ DISCORD_GUILD_ID: GUILD }, "other.token")).toEqual({
			guildId: GUILD,
			token: "other.token",
		});
	});
});

describe("ban list", () => {
	test("reads every page", async () => {
		const first = Array.from({ length: 1000 }, (_, i) =>
			banOf(
				String(100_000_000_000_000_000n + BigInt(i)),
				i === 0 ? "spam" : null
			)
		);
		const { calls, config } = fakeDiscord(
			json(first),
			json([banOf("900000000000000000", "[titan.tf] cheating")])
		);
		const bans = await listBans(config);
		expect(bans.size).toBe(1001);
		expect(bans.get("100000000000000000")).toBe("spam");
		expect(bans.get("100000000000000001")).toBe("");
		expect(bans.get("900000000000000000")).toBe("[titan.tf] cheating");
		expect(calls).toHaveLength(2);
		expect(calls[0]?.url).toBe(
			`${DISCORD_API}/guilds/${GUILD}/bans?limit=1000`
		);
		expect(calls[1]?.url).toContain("after=100000000000000999");
		expect(calls[0]?.headers.authorization).toBe(`Bot ${TOKEN}`);
	});

	test("a refused read throws, so nothing is lifted on a bad read", async () => {
		const { config } = fakeDiscord(json({ message: "Missing Access" }, 403));
		await expect(listBans(config)).rejects.toBeInstanceOf(DiscordBanError);
	});

	test("an answer that is not a full list throws", async () => {
		const page = Array.from({ length: 1000 }, (_, i) =>
			banOf(String(100_000_000_000_000_000n + BigInt(i)))
		);
		const bad: Response[][] = [
			[json(null)],
			[json({})],
			[json([{ reason: "spam" }])],
			[json(page), json(null)],
			[json(page), json({ message: "Server Error" }, 500)],
			// Longer than what is read: the rest would count as unbanned.
			Array.from({ length: 20 }, () => json(page)),
		];
		for (const answers of bad) {
			const { config } = fakeDiscord(...answers);
			// biome-ignore lint/performance/noAwaitInLoops: one case at a time
			await expect(listBans(config)).rejects.toThrow("Discord ban list");
		}
	});
});

describe("one account's ban", () => {
	const ID = "100000000000000001";

	test("the reason, or null only when Discord says it is not banned", async () => {
		const { calls, config } = fakeDiscord(
			json(banOf(ID, "spam")),
			json({ code: 10_026, message: "Unknown Ban" }, 404)
		);
		expect(await readBan(config, ID)).toBe("spam");
		expect(await readBan(config, ID)).toBeNull();
		expect(calls[0]?.method).toBe("GET");
		expect(calls[0]?.url).toBe(`${DISCORD_API}/guilds/${GUILD}/bans/${ID}`);
	});

	test("any other answer throws", async () => {
		const answers = [
			json({ code: 10_004, message: "Unknown Guild" }, 404),
			json({ message: "Missing Access" }, 403),
			json({}),
		];
		for (const answer of answers) {
			const { config } = fakeDiscord(answer);
			// biome-ignore lint/performance/noAwaitInLoops: one case at a time
			await expect(readBan(config, ID)).rejects.toBeInstanceOf(DiscordBanError);
		}
	});
});

describe("ban and unban", () => {
	test("a ban carries the reason in the audit log header", async () => {
		const { calls, config } = fakeDiscord();
		await banOnDiscord(config, "100000000000000001", "[titan.tf] cheating, à");
		expect(calls[0]?.method).toBe("PUT");
		expect(calls[0]?.url).toBe(
			`${DISCORD_API}/guilds/${GUILD}/bans/100000000000000001`
		);
		expect(calls[0]?.headers["x-audit-log-reason"]).toBe(
			encodeURIComponent("[titan.tf] cheating, à")
		);
	});

	test("a refused ban throws", async () => {
		const { config } = fakeDiscord(
			json({ message: "Missing Permissions" }, 403)
		);
		await expect(
			banOnDiscord(config, "100000000000000001", "x")
		).rejects.toBeInstanceOf(DiscordBanError);
	});

	test("an unban of a ban already gone counts as done", async () => {
		const { calls, config } = fakeDiscord(
			json({ message: "Unknown Ban" }, 404)
		);
		await unbanOnDiscord(config, "100000000000000001", "lifted");
		expect(calls[0]?.method).toBe("DELETE");
	});

	test("the reason is cut to Discord's 512 characters", () => {
		expect(decodeURIComponent(auditReason("x".repeat(600)))).toHaveLength(512);
		// The cut falls inside the emoji: half of it can't be sent.
		const cut = decodeURIComponent(auditReason(`${"x".repeat(511)}😀`));
		expect(cut).toBe("x".repeat(511));
	});
});

describe("audit log", () => {
	test("the newest ban of each member gives the moderator", async () => {
		const { calls, config } = fakeDiscord(
			json({
				audit_log_entries: [
					{ reason: "raid", target_id: "1", user_id: "mod-2" },
					{ reason: "old", target_id: "1", user_id: "mod-1" },
					{ target_id: "2", user_id: null },
				],
			})
		);
		const audit = await recentBanAudit(config);
		expect(audit.get("1")).toEqual({ moderatorId: "mod-2", reason: "raid" });
		expect(audit.get("2")).toEqual({ moderatorId: null, reason: "" });
		expect(calls[0]?.url).toContain(`action_type=${MEMBER_BAN_ADD}`);
	});

	test("an unreadable audit log is empty, not an error", async () => {
		const { config } = fakeDiscord(json({}, 403));
		expect((await recentBanAudit(config)).size).toBe(0);
	});
});
