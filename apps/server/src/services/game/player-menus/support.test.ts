// `!support` (titantf/titan#1954): the player's own tickets and nobody else's,
// one answer or ticket per typed line, and the website's limits.
//
// Run: bun test src/services/game/player-menus/support.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	type mongoose,
	ProfileModel,
	RateLimitModel,
	SupportReplyModel,
	SupportTicketModel,
	TICKET_STATUS,
} from "@hype/db";
import { PlayerMenuActResponse, PlayerMenuScreen } from "@hype/game-contract";

import type { App } from "../../../app";
import {
	A,
	B,
	getJson,
	PLAYERS_CHAT_MODELS,
	resetPlayersChat,
} from "../players-chat/testing";
import { setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";

const HOUR_MS = 3_600_000;
const NO_TICKET = "404 NOT_FOUND This ticket does not exist.";

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupGameTests([
		...PLAYERS_CHAT_MODELS,
		"BugReport",
		"IdempotencyRecord",
		"RateLimit",
		"SupportReply",
	]);
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	sim = await createSimServer(app);
	sim.connect(A);
	sim.connect(B);
	await sim.flush();
});

async function userIdOf(steamId: string) {
	const profile = await ProfileModel.findOne({ steamId }).lean();
	if (!profile?.userId) {
		throw new Error(`no profile for ${steamId}`);
	}
	return profile.userId;
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR_MS);

async function addTicket(
	number: number,
	more: Record<string, unknown> = {},
	steamId = A
) {
	return await SupportTicketModel.create({
		category: "General",
		createdAt: hoursAgo(5),
		message: "My items are gone.",
		number,
		status: TICKET_STATUS.open,
		steamId,
		subject: `Subject ${number}`,
		userId: await userIdOf(steamId),
		...more,
	});
}

async function addStaffReply(
	ticket: { _id: mongoose.Types.ObjectId },
	message: string,
	hours = 2
) {
	return await SupportReplyModel.create({
		createdAt: hoursAgo(hours),
		message,
		staff: true,
		ticketId: ticket._id,
		userId: await userIdOf(B),
	});
}

const pathOf = (page: string, steamId = A) =>
	`/players/${steamId}/menus/support?page=${encodeURIComponent(page)}`;

async function read(page = ""): Promise<PlayerMenuScreen> {
	const { body, status } = await getJson(sim, pathOf(page));
	expect(status).toBe(200);
	return PlayerMenuScreen.parse(body);
}

const pick = (action: string, more: Record<string, unknown> = {}) =>
	sim.request("POST", "/player-menu", {
		action,
		key: crypto.randomUUID(),
		menu: "support",
		page: "",
		steamId: A,
		text: "Hello, I need help.",
		...more,
	});

async function errorOf(answer: Response): Promise<string> {
	const { error } = (await answer.json()) as {
		error: { code: string; message: string };
	};
	return `${answer.status} ${error.code} ${error.message}`;
}

const readError = async (page: string, server = sim) =>
	errorOf(await server.request("GET", pathOf(page)));

const openTickets = () => SupportTicketModel.countDocuments({});
const answers = () => SupportReplyModel.countDocuments({});

describe("the list", () => {
	test("no tickets: only the row for a new one", async () => {
		const screen = await read();
		expect(screen).toMatchObject({
			site: "/tickets",
			text: "You have no open tickets.",
			title: "Support",
		});
		expect(screen.rows.map(({ id, kind }) => [id, kind])).toEqual([
			["new", "page"],
		]);
	});

	test("the player's open tickets with their state, answered ones first", async () => {
		await addTicket(1, { status: TICKET_STATUS.supportReply });
		await addTicket(2);
		await addTicket(3, { status: TICKET_STATUS.closed });
		await addTicket(4, {}, B);
		const { rows, text } = await read();
		expect(text).toBe("Open tickets: 2, answered by staff: 1");
		expect(rows.slice(1).map((row) => [row.id, row.text])).toEqual([
			["t:1", "Answered: Subject 1"],
			["t:2", "Waiting: Subject 2"],
		]);
	});
});

describe("one ticket", () => {
	test("its state and its messages, the newest first", async () => {
		const ticket = await addTicket(7, { status: TICKET_STATUS.supportReply });
		const reply = await addStaffReply(ticket, "**Which** items?");
		const screen = await read("t:7");
		expect(screen).toMatchObject({
			site: "/tickets/7",
			text: "Staff answered.\n\nSubject 7",
			title: "Support -> Ticket #7",
		});
		expect(screen.rows.map(({ id, kind, text }) => [id, kind, text])).toEqual([
			["answer:7", "say", "Write an answer"],
			[`m:7:${reply.id}:0`, "page", "Staff, 2 h ago: Which items?"],
			["m:7:first:0", "page", "You, 5 h ago: My items are gone."],
		]);
	});

	test("a long message is read in parts, and no word is lost", async () => {
		const words = Array.from({ length: 120 }, (_, i) => `word${i}`).join(" ");
		await addTicket(7, { message: words });
		const first = await read("m:7:first:0");
		expect(first.text).toStartWith("You, 5 h ago (1/3)\n\nword0 ");
		expect(first.rows.map(({ id }) => id)).toEqual(["m:7:first:1", "answer:7"]);
		const last = await read("m:7:first:2");
		expect(last.rows.map(({ id }) => id)).toEqual(["answer:7"]);
		const parts = [first, await read("m:7:first:1"), last];
		expect(parts.map(({ text }) => text.split("\n\n")[1]).join(" ")).toBe(
			words
		);
		expect(await readError("m:7:first:3")).toStartWith("404 NOT_FOUND");
	});

	test("an answer is written once and waits for staff again", async () => {
		await addTicket(7, { status: TICKET_STATUS.supportReply });
		const key = crypto.randomUUID();
		const more = { key, page: "t:7", text: "  The hats.  " };
		const first = await pick("answer:7", more);
		const again = await pick("answer:7", more);
		expect([first.status, again.status]).toEqual([200, 200]);
		const { message, screen } = PlayerMenuActResponse.parse(await first.json());
		expect(message).toBe("Your answer is on ticket #7.");
		expect(screen.page).toBe("t:7");
		expect(screen.text).toStartWith("Waiting for staff.");
		expect(await SupportReplyModel.find({}).lean()).toMatchObject([
			{ message: "The hats.", staff: false, userId: await userIdOf(A) },
		]);
	});

	test("the ticket of another player is not there", async () => {
		const ticket = await addTicket(8, {}, B);
		const reply = await addStaffReply(ticket, "Only for B.");
		expect([
			await readError("t:8"),
			await readError("m:8:first:0"),
			await readError(`m:8:${reply.id}:0`),
			await errorOf(await pick("answer:8")),
			await errorOf(await pick("answer:9")),
		]).toEqual(Array.from({ length: 5 }, () => NO_TICKET));
		expect(await answers()).toBe(1);
	});

	test("a message of another ticket is not there", async () => {
		await addTicket(7);
		const reply = await addStaffReply(await addTicket(8, {}, B), "Only for B.");
		expect(await readError(`m:7:${reply.id}:0`)).toStartWith("404 NOT_FOUND");
	});
});

describe("a new ticket", () => {
	test("first a topic group, then a topic to type for", async () => {
		const groups = await read("new");
		expect(groups.site).toBe("/tickets/new");
		const labels = groups.rows.map(({ text }) => text);
		expect(labels).toContain("Gems");
		expect(labels).not.toContain("Staff Applications");
		const { rows } = await read("new:Gems");
		expect(rows.map(({ id, kind }) => [id, kind])).toEqual([
			["open:Recover a Failed Delivery", "say"],
			["open:Missing Items", "say"],
		]);
		expect(rows[1]?.confirm).toStartWith("Missing Items: type in chat");
	});

	test("one typed line opens one ticket", async () => {
		const more = { key: crypto.randomUUID(), page: "new:Gems" };
		const first = await pick("open:Missing Items", more);
		const again = await pick("open:Missing Items", more);
		expect([first.status, again.status]).toEqual([200, 200]);
		const tickets = await SupportTicketModel.find({}).lean();
		expect(tickets).toMatchObject([
			{
				category: "Missing Items",
				message: "Hello, I need help.",
				source: "game",
				status: TICKET_STATUS.open,
				steamId: A,
				subject: "Hello, I need help.",
				userId: await userIdOf(A),
			},
		]);
		const { message, screen } = PlayerMenuActResponse.parse(await first.json());
		expect(message).toStartWith(`Ticket #${tickets[0]?.number} is open.`);
		expect(screen.page).toBe("");
		expect(screen.rows[1]?.id).toBe(`t:${tickets[0]?.number}`);
	});

	test("a long line is the whole message, and its start is the subject", async () => {
		const text = "a".repeat(255);
		expect((await pick("open:General", { text })).status).toBe(200);
		expect(await SupportTicketModel.findOne({}).lean()).toMatchObject({
			message: text,
			subject: "a".repeat(150),
		});
	});

	test.each([
		"open:Applying for Staff Position",
		"open:Ban me",
		"open:",
		"close:7",
	])("%p opens nothing", async (action) => {
		expect(await errorOf(await pick(action))).toStartWith("404 NOT_FOUND");
		expect(await openTickets()).toBe(0);
	});
});

describe("limits", () => {
	test("an empty line sends nothing", async () => {
		await addTicket(7);
		const refusal =
			"400 BAD_REQUEST Nothing was sent: type your message in chat.";
		expect([
			await errorOf(await pick("answer:7", { text: "   " })),
			await errorOf(await pick("open:General", { text: "" })),
		]).toEqual([refusal, refusal]);
		expect([await openTickets(), await answers()]).toEqual([1, 0]);
	});

	test.each([
		["open:General", "support.ticket.create", 5],
		["answer:7", "support.ticket.reply", 20],
	])("%s counts with the website", async (action, key, max) => {
		await addTicket(7);
		await RateLimitModel.create({
			count: max - 1,
			key: `${key}:u:${await userIdOf(A)}`,
			resetAt: hoursAgo(-1),
		});
		expect((await pick(action)).status).toBe(200);
		const before = [await openTickets(), await answers()];
		const refused = await errorOf(await pick(action));
		expect(refused).toStartWith("429 RATE_LIMITED You ");
		expect(refused).toContain("Try again in ");
		expect([await openTickets(), await answers()]).toEqual(before);
	});
});

describe("who may use it", () => {
	test.each(["nope", "t:x", "new:Nope", "new:Staff Applications", "m:7:first"])(
		"page %p is not there",
		async (page) => {
			expect(await readError(page)).toStartWith("404 NOT_FOUND");
		}
	);

	test("not for a player who is on no server of the caller", async () => {
		await addTicket(7);
		const elsewhere = await createSimServer(app);
		expect(await readError("t:7", elsewhere)).toStartWith("403 NOT_PRESENT");
		const answer = await elsewhere.request("POST", "/player-menu", {
			action: "answer:7",
			key: crypto.randomUUID(),
			menu: "support",
			page: "t:7",
			steamId: A,
			text: "Hello",
		});
		expect(await errorOf(answer)).toStartWith("403 NOT_PRESENT");
		expect(await answers()).toBe(0);
	});
});
