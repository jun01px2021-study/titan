// The reported player on a report's page and a ban given from there (#2066),
// end to end through the app: only a Steam ID, a profile link or the writer
// of the content is certain, a typed name is a whole name or nobody, and the
// ban keeps the report's number, with the staff log and role check of any ban.
import { describe, expect, test } from "bun:test";
import type { Reported } from "@hype/contracts/admin-report-player";
import type { ReportDetail } from "@hype/contracts/admin-reports";
import { BanModel, PostModel, ServerLogModel, TICKET_STATUS } from "@hype/db";
import { toAccountId } from "@hype/db/lib/steamid";

import { storeOf } from "../../services/support/cases";
import type { SessionUser } from "../../testing/session-users";
import { loadParityAdminSuite } from "../admin/parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();

let nextNumber = 9700;

/** A report by `reporter`; returns its number. */
async function record(
	reporter: SessionUser,
	fields: Record<string, unknown> = {}
) {
	nextNumber += 1;
	const category = String(fields.category ?? "Player Report");
	await storeOf(category).records.create({
		message: "They cheat",
		number: nextNumber,
		status: TICKET_STATUS.open,
		subject: `Report ${nextNumber}`,
		userId: reporter.id,
		...fields,
		category,
	});
	return nextNumber;
}

/** A report as the player report form writes it. */
async function playerReport(
	name: string,
	identity: string,
	reporter?: SessionUser
) {
	return await record(reporter ?? (await makeUser("user")), {
		message: `**Player Information**\n\n${identity}\n\n\n\n**Evidence**\n\nA clip\n\n\n\n**Details**\n\nThey cheat`,
		ref: { id: name.toLowerCase(), type: "player" },
	});
}

async function detailOf(number: number): Promise<ReportDetail> {
	const res = await call("GET", `/api/support/admin/reports/${number}`, {
		user: staff.mod,
	});
	expect(res.status).toBe(200);
	return (await res.json()) as ReportDetail;
}

/** The match and the ids of the players of a report. */
async function matchOf(number: number) {
	const { reported } = await detailOf(number);
	const { match, players } = reported as Reported;
	return { ids: players.map((p) => p.id).sort(), match };
}

const ban = async (
	target: SessionUser,
	reportNumber: number,
	user: SessionUser = staff.mod
) =>
	await call("POST", `/api/admin/users/${target.id}/ban`, {
		body: { expiresInDays: 1, reason: "Cheating", reportNumber },
		user,
	});

describe("the reported player (#2066)", () => {
	test("one Steam ID in the form is certain, in any format", async () => {
		const player = await makeUser("user", "Dingo Certain");
		const steam3 = `[U:1:${toAccountId(player.steamId)}]`;
		const link = `https://steamcommunity.com/profiles/${player.steamId}`;
		for (const identity of [player.steamId, steam3, link]) {
			// biome-ignore lint/performance/noAwaitInLoops: one report at a time
			const number = await playerReport("other name", identity);
			expect(await matchOf(number)).toEqual({
				ids: [player.id],
				match: "certain",
			});
		}
	});

	test("the reporter's own Steam ID is left out", async () => {
		const player = await makeUser("user");
		const reporter = await makeUser("user");
		const number = await playerReport(
			"somebody",
			`${reporter.steamId} ${player.steamId}`,
			reporter
		);
		expect(await matchOf(number)).toEqual({
			ids: [player.id],
			match: "certain",
		});
	});

	test("several Steam IDs leave the choice to staff", async () => {
		const one = await makeUser("user");
		const two = await makeUser("user");
		const number = await playerReport(
			"nobody here",
			`${one.steamId}\n${two.steamId}`
		);
		expect(await matchOf(number)).toEqual({
			ids: [one.id, two.id].sort(),
			match: "unsure",
		});
	});

	test("a Steam ID without an account never becomes a namesake", async () => {
		await makeUser("user", "Dingo Namesake");
		const unknown = "76561198399999999";
		const number = await playerReport("Dingo Namesake", unknown);
		expect((await detailOf(number)).reported).toEqual({
			match: "none",
			players: [],
			typed: unknown,
		});
	});

	test("a typed name is a whole name, of one player or several", async () => {
		const player = await makeUser("user", "Dingo Whole");
		const byName = await playerReport("dingo whole", "no idea");
		expect(await matchOf(byName)).toEqual({ ids: [player.id], match: "name" });

		const start = await playerReport("Dingo Who", "no idea");
		expect(await matchOf(start)).toEqual({ ids: [], match: "none" });

		const twin = await makeUser("user", "DINGO WHOLE");
		expect(await matchOf(byName)).toEqual({
			ids: [player.id, twin.id].sort(),
			match: "unsure",
		});
	});

	test("a Steam ID in a text with no named player is a hint only", async () => {
		const player = await makeUser("user");
		const number = await record(await makeUser("user"), {
			category: "Griefing",
			message: `It was ${player.steamId} I think`,
		});
		expect(await matchOf(number)).toEqual({
			ids: [player.id],
			match: "unsure",
		});
	});

	test("the writer of reported content is certain", async () => {
		const author = await makeUser("user");
		const post = await PostModel.create({
			authorId: author.id,
			authorSteamId: author.steamId,
			message: "A reported post",
		});
		const number = await record(await makeUser("user"), {
			category: "Report Post",
			ref: { id: String(post._id), type: "post" },
		});
		expect(await matchOf(number)).toEqual({
			ids: [author.id],
			match: "certain",
		});
	});
});

describe("a ban given from a report (#2066)", () => {
	test("keeps the number, shows on the report, is in the staff log", async () => {
		const player = await makeUser("user", "Dingo Banned");
		const number = await playerReport("Dingo Banned", player.steamId);
		expect((await detailOf(number)).bans).toEqual([]);

		expect((await ban(player, number)).status).toBe(200);

		const { bans, reported } = await detailOf(number);
		expect(bans).toHaveLength(1);
		expect(bans?.[0]).toMatchObject({
			by: { id: staff.mod.id },
			permanent: false,
			player: { banned: true, id: player.id },
			reason: "Cheating",
			revokedAt: null,
			servers: ["*"],
		});
		expect(reported?.players[0]?.banned).toBe(true);
		expect(
			await ServerLogModel.countDocuments({
				message: { $regex: `for report #${number}` },
			})
		).toBe(1);
	});

	test("a report that does not exist bans nobody", async () => {
		const player = await makeUser("user");
		const res = await ban(player, 1);
		expect(res.status).toBe(404);
		expect(await BanModel.exists({ steamId: player.steamId })).toBeNull();
	});

	test("the server refuses staff without the right", async () => {
		const mod = await makeUser("mod");
		const player = await makeUser("user");
		const number = await playerReport("a moderator", mod.steamId);
		expect((await ban(mod, number)).status).toBe(403);
		expect((await ban(mod, number, player)).status).toBe(403);
		expect((await detailOf(number)).bans).toEqual([]);
	});
});
