// The staff board (#497) end to end through the app: staff only, one card per
// record in the column of its real state, no private player data, and moves
// that run the record's own action.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	BOARD_COLUMNS,
	type BoardCard,
	type BoardColumn,
	type BoardResponse,
	boardResponse,
} from "@hype/contracts/staff-board";
import {
	ApplicationThreadModel,
	BugReportModel,
	DiscordFeedPostModel,
	ForumCommentModel,
	ForumThreadModel,
	GithubIssueModel,
	mongoose,
	NotificationModel,
	PlayerReportModel,
	ServerLogModel,
	SupportRelayModel,
	SupportTicketModel,
	TICKET_STATUS,
} from "@hype/db";

import { forgetBoard } from "../../services/admin/board/board";
import type { SessionUser } from "../../testing/session-users";
import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();

const BOARD = "/api/admin/board";
const { closed, open, supportReply } = TICKET_STATUS;
const DISCORD_ID = "215000000000000001";

let player: SessionUser;
let nextNumber = 9000;

type Records = typeof SupportTicketModel;

async function record(records: Records, fields: Record<string, unknown> = {}) {
	nextNumber += 1;
	await records.create({
		category: "General",
		number: nextNumber,
		status: open,
		subject: `Board test ${nextNumber}`,
		userId: player.id,
		...fields,
	});
	return nextNumber;
}

const move = (
	user: SessionUser | undefined,
	kind: string,
	number: number,
	to: BoardColumn
) => call("POST", `${BOARD}/move`, { body: { kind, number, to }, user });

async function board(user: SessionUser, query = ""): Promise<BoardResponse> {
	forgetBoard();
	const res = await call("GET", `${BOARD}${query}`, { user });
	expect(res.status).toBe(200);
	return boardResponse.parse(await res.json());
}

const cardsOf = (b: BoardResponse): BoardCard[] =>
	b.columns.flatMap((c) => c.cards);

async function cardOf(key: string, user = staff.mod) {
	return cardsOf(await board(user, "?limit=600")).find((c) => c.key === key);
}

beforeEach(async () => {
	player ??= await makeUser("user", "Quiet Player");
	await Promise.all([
		ApplicationThreadModel.deleteMany({}),
		BugReportModel.deleteMany({}),
		DiscordFeedPostModel.deleteMany({}),
		GithubIssueModel.deleteMany({}),
		PlayerReportModel.deleteMany({}),
		SupportRelayModel.deleteMany({}),
		SupportTicketModel.deleteMany({}),
	]);
});

describe("who may see and use the board", () => {
	test("signed out 401, a player 403, a mod 200", async () => {
		const number = await record(SupportTicketModel);
		expect((await call("GET", BOARD)).status).toBe(401);
		expect((await call("GET", BOARD, { user: player })).status).toBe(403);
		expect((await call("GET", BOARD, { user: staff.mod })).status).toBe(200);
		expect((await move(undefined, "ticket", number, "done")).status).toBe(401);
		expect((await move(player, "ticket", number, "done")).status).toBe(403);
		expect((await SupportTicketModel.findOne({ number }))?.status).toBe(open);
	});

	test("a mod cannot move a GitHub issue", async () => {
		expect((await move(staff.mod, "issue", 1, "waiting")).status).toBe(403);
	});
});

describe("what is on the board", () => {
	test("each record once, under its source and in its column", async () => {
		const thread = await ForumThreadModel.create({
			authorId: player.id,
			message: "x",
			steamId: player.steamId,
			title: "Trading tips",
		});
		const comment = await ForumCommentModel.create({
			authorId: player.id,
			message: "x",
			steamId: player.steamId,
			threadId: thread._id,
		});
		const plain = await record(SupportTicketModel);
		const taken = await record(SupportTicketModel, {
			assigneeId: staff.mod.id,
			priority: "high",
			source: "discord",
		});
		const bug = await record(BugReportModel, {
			category: "Website Bug",
			github: { issue: 77, url: "https://github.com/titantf/titan/issues/77" },
			status: supportReply,
		});
		const report = await record(PlayerReportModel, {
			category: "Report Comment",
			ref: { id: String(comment._id), type: "forum_comment" },
			source: "discord",
			status: closed,
		});
		await GithubIssueModel.create({
			labels: ["status:in-progress", "priority:high"],
			number: 12,
			openedAt: new Date(),
			state: "open",
			title: "An issue",
			updatedAt: new Date(),
			url: "https://github.com/titantf/titan/issues/12",
		});

		const b = await board(staff.mod);
		expect(b.columns.map((c) => c.column)).toEqual([...BOARD_COLUMNS]);
		const cards = new Map(cardsOf(b).map((c) => [c.key, c]));
		expect(cards.size).toBe(5);
		expect(cards.get(`ticket:${plain}`)).toMatchObject({
			column: "new",
			href: `/admin/support/tickets/${plain}`,
			source: "ticket",
		});
		expect(cards.get(`ticket:${taken}`)).toMatchObject({
			assignees: [staff.mod.name],
			column: "in-progress",
			priority: "High",
			source: "discord",
			urgent: true,
		});
		expect(cards.get(`bug:${bug}`)).toMatchObject({
			column: "waiting",
			issue: { number: 77 },
			source: "ticket",
		});
		expect(cards.get(`report:${report}`)).toMatchObject({
			column: "done",
			detail: "Reply in “Trading tips”",
			source: "forum",
		});
		expect(cards.get("issue:12")).toMatchObject({
			column: "in-progress",
			labels: ["status:in-progress"],
			moves: [],
			source: "github",
		});
		expect(b.open).toEqual({ discord: 1, forum: 0, github: 1, ticket: 2 });

		const forum = await board(staff.mod, "?source=forum&q=trading");
		expect(cardsOf(forum).map((c) => c.key)).toEqual([`report:${report}`]);
	});

	test("a finished record leaves after a week", async () => {
		const number = await record(SupportTicketModel, { status: closed });
		expect(await cardOf(`ticket:${number}`)).toBeDefined();
		await SupportTicketModel.collection.updateOne(
			{ number },
			{ $set: { updatedAt: new Date(Date.now() - 8 * 86_400_000) } }
		);
		expect(await cardOf(`ticket:${number}`)).toBeUndefined();
	});

	test("a failed Discord answer is a card until a newer one is sent", async () => {
		const number = await record(SupportTicketModel);
		const relay = {
			channel: "discord" as const,
			target: DISCORD_ID,
			text: "Secret answer",
			ticketId: new mongoose.Types.ObjectId(),
			ticketNumber: number,
		};
		await SupportRelayModel.create({ ...relay, state: "failed" });
		expect(await cardOf(`relay:${number}`)).toMatchObject({
			column: "new",
			href: `/admin/support/tickets/${number}`,
			moves: [],
			source: "discord",
		});
		await SupportRelayModel.create({
			...relay,
			createdAt: new Date(Date.now() + 1000),
			state: "sent",
		});
		expect(await cardOf(`relay:${number}`)).toBeUndefined();
	});

	test("an application is no card, its failed Discord answer is", async () => {
		const number = await record(ApplicationThreadModel, {
			category: "Moderator Application",
		});
		await SupportRelayModel.create({
			channel: "discord",
			state: "failed",
			target: DISCORD_ID,
			text: "Secret answer",
			ticketId: new mongoose.Types.ObjectId(),
			ticketNumber: number,
		});
		const cards = cardsOf(await board(staff.mod, "?limit=600"));
		expect(cards.filter((c) => c.number === number)).toMatchObject([
			{
				href: `/admin/support/tickets/${number}`,
				kind: "relay",
				label: `Application #${number}`,
			},
		]);
	});

	test("failed feed posts are one card per feed", async () => {
		const post = (key: string) => ({
			feed: "casino" as const,
			key,
			lastStatus: 404,
			staleAt: new Date(),
			state: "failed" as const,
		});
		await DiscordFeedPostModel.create([post("a"), post("b")]);
		expect(await cardOf("feed:casino:failed")).toMatchObject({
			column: "new",
			detail: "Discord answered with error 404.",
			title: "2 posts did not arrive on Discord",
		});
	});

	test("no player name, id, address or answer text is in the answer", async () => {
		const number = await record(SupportTicketModel, {
			message: "My private words",
			subject: "Help quiet@example.test from 203.0.113.7",
		});
		await SupportRelayModel.create({
			channel: "discord",
			state: "failed",
			target: DISCORD_ID,
			text: "Secret answer",
			ticketNumber: number,
		});
		forgetBoard();
		const text = await (await call("GET", BOARD, { user: staff.mod })).text();
		expect(text).toContain(`Ticket #${number}`);
		for (const hidden of [
			"quiet@example.test",
			"203.0.113.7",
			"My private words",
			"Secret answer",
			DISCORD_ID,
			player.id,
			player.name,
			player.steamId,
		]) {
			expect(text).not.toContain(hidden);
		}
	});
});

describe("moving a card", () => {
	const statusOf = async (records: Records, number: number) =>
		await records.findOne({ number }).lean();

	test("a ticket is taken, put to waiting, closed and opened again", async () => {
		const number = await record(SupportTicketModel);
		const go = async (to: BoardColumn) => {
			const res = await move(staff.mod, "ticket", number, to);
			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({ column: to });
			return await statusOf(SupportTicketModel, number);
		};
		const taken = await go("in-progress");
		expect(String(taken?.assigneeId)).toBe(staff.mod.id);
		expect((await go("waiting"))?.status).toBe(supportReply);
		expect((await go("done"))?.status).toBe(closed);
		expect(
			await NotificationModel.countDocuments({ recipientId: player.id })
		).toBeGreaterThan(0);
		// Already there: fine, and nothing happens twice.
		await go("done");
		expect(
			await ServerLogModel.countDocuments({
				message: { $regex: `closed ticket #${number} on the staff board$` },
			})
		).toBe(1);
		expect(await go("in-progress")).toMatchObject({ status: open });
		expect((await go("new"))?.assigneeId).toBeUndefined();
	});

	test("reports change their status, and cannot be taken", async () => {
		for (const [kind, records, category] of [
			["bug", BugReportModel, "Website Bug"],
			["report", PlayerReportModel, "Player Report"],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one kind after the other
			const number = await record(records, { category });
			const refused = await move(staff.mod, kind, number, "in-progress");
			expect(refused.status).toBe(409);
			expect((await move(staff.mod, kind, number, "waiting")).status).toBe(200);
			expect((await statusOf(records, number))?.status).toBe(supportReply);
			expect((await move(staff.mod, kind, number, "done")).status).toBe(200);
			expect((await statusOf(records, number))?.status).toBe(closed);
			expect((await move(staff.mod, kind, number, "new")).status).toBe(200);
			expect((await statusOf(records, number))?.status).toBe(open);
		}
	});

	test("a record that is not there is a 404", async () => {
		expect((await move(staff.mod, "ticket", 1, "done")).status).toBe(404);
	});
});
