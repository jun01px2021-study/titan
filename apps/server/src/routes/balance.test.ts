// The Balance Workshop's votes (titantf/titan#1706): players suggest a weapon
// change and vote on it, the job ends the vote, and only the staff vote
// (#1824) makes it a version of the list.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { attributesOf } from "@hype/contracts/balance/changes";
import type {
	BalanceAttribute,
	BalanceListDetail,
} from "@hype/contracts/balance/lists";
import type {
	BalanceLive,
	BalancePlaces,
	BalanceSuggestion,
	BalanceSuggestionPage,
	BalanceVoteResult,
} from "@hype/contracts/balance/suggestions";

import type { AppEnv } from "../lib/http";
import { addVoters, settleByVote } from "../testing/staff-vote";
import {
	buildApp,
	connect,
	db,
	disconnect,
	errorCode,
	freshData,
	logMessages,
	send,
} from "./servers/admin/maps-commands.testing";

const { Hono } = await import("hono");
const { onError } = await import("../lib/http");
const { balanceRoutes } = await import("./balance");
const { closeBalanceVotes } = await import(
	"../services/balance/suggestion-decisions"
);

const {
	BalanceSuggestionModel,
	BalanceVersionModel,
	BalanceVoteModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	UpdateEntryModel,
} = db;
const admin = buildApp("admin");
const mod = buildApp("mod");
const LIST = "/x1000/suggestions";
const STAFF = "/admin/balance";
const BAT = "tf_weapon_bat";

/** The player routes, signed in as `id`; null: a visitor. */
function site(id: string | null, role = "user") {
	const app = new Hono<AppEnv>();
	app.use(async (c, next) => {
		if (id) {
			c.set("user", {
				id,
				name: "Player",
				role,
			} as unknown as NonNullable<AppEnv["Variables"]["user"]>);
		}
		await next();
	});
	app.route("/", balanceRoutes);
	app.onError(onError);
	return app;
}
const player = () => site(String(new mongoose.Types.ObjectId()));
type Site = ReturnType<typeof site>;

beforeAll(connect, 60_000);
beforeEach(async () => {
	await freshData();
	await addVoters();
	await Promise.all([
		BalanceSuggestionModel.deleteMany({}),
		BalanceVersionModel.deleteMany({}),
		BalanceVoteModel.deleteMany({}),
		UpdateEntryModel.deleteMany({}),
	]);
});
afterAll(disconnect);

const bat = (damage: string, rate = "0.4"): BalanceAttribute[] => [
	{ name: "fire rate bonus", value: rate },
	{ name: "damage bonus", value: damage },
];
const suggest = (as: Site, attributes: BalanceAttribute[], base = 0) =>
	send(as, "POST", LIST, {
		attributes,
		base,
		id: BAT,
		reason: "It is too strong",
	});
const suggested = async (
	attributes = bat("8"),
	as = player()
): Promise<BalanceSuggestion> => {
	const res = await suggest(as, attributes);
	expect(res.status).toBe(200);
	return (await res.json()) as BalanceSuggestion;
};
const places = async (as: Site) =>
	(await (await as.request("/places")).json()) as BalancePlaces;
/** `count` open suggestions of `userId`, on weapons nobody else is about. */
const openMany = (userId: string, count: number) =>
	BalanceSuggestionModel.insertMany(
		Array.from({ length: count }, (_, i) => ({
			closesAt: new Date(Date.now() + 60_000),
			list: "x1000",
			openKey: `${userId}-${i}`,
			userId,
			weaponId: BAT,
		}))
	);
const edit = (
	as: Site,
	id: string,
	attributes: BalanceAttribute[],
	reason = "It is too strong"
) => send(as, "PUT", `/suggestions/${id}`, { attributes, base: 0, reason });
const vote = (as: Site, id: string, value: number) =>
	send(as, "PUT", `/suggestions/${id}/vote`, { value });
const read = async (id: string) =>
	(await (
		await site(null).request(`/suggestions/${id}`)
	).json()) as BalanceSuggestion;
const live = async () =>
	(await (await site(null).request("/x1000")).json()) as BalanceLive;
/** Ends the vote of `id` with these counts. */
const endVote = async (id: string, upvotes: number, downvotes: number) => {
	await BalanceSuggestionModel.updateOne(
		{ _id: id },
		{ closesAt: new Date(Date.now() - 1000), downvotes, upvotes }
	);
	return closeBalanceVotes();
};
/** Other values for a suggestion that passed the player vote. */
const propose = (
	id: string,
	attributes: BalanceAttribute[],
	base: number,
	as = admin
) =>
	send(as, "PUT", `${STAFF}/suggestions/${id}/proposal`, {
		attributes,
		base,
		note: "",
	});
const liveChanges = async () =>
	(
		(await (
			await send(admin, "GET", `${STAFF}/x1000`)
		).json()) as BalanceListDetail
	).changes;
const problem = async (res: Response) => [res.status, await errorCode(res)];

describe("suggesting", () => {
	test("keeps old and new, shows it to everyone, changes no version", async () => {
		const made = await suggested();
		expect(made.weapon).toEqual({ id: BAT, name: "Bat" });
		expect(made.status).toBe("open");
		expect(made.after).toEqual(bat("8"));
		expect(made.before).not.toEqual(made.after);

		const page = (await (
			await site(null).request(LIST)
		).json()) as BalanceSuggestionPage;
		expect(page.items.map(({ id }) => id)).toEqual([made.id]);
		expect(await live()).toEqual({
			changes: [],
			open: [{ id: made.id, weapon: BAT }],
			version: 0,
			voted: [],
		});
	});

	test("a visitor, the same change twice, no change, too far and an old version", async () => {
		expect((await suggest(site(null), bat("8"))).status).toBe(401);
		const { before, id } = await suggested();
		const again = await suggest(player(), bat("8.0"));
		expect(again.status).toBe(409);
		expect(await again.json()).toMatchObject({
			error: { code: "BALANCE_SUGGESTED", details: { id } },
		});
		expect(await problem(await suggest(player(), before))).toEqual([
			409,
			"BALANCE_SAME",
		]);
		expect((await suggest(player(), bat("8", "0.01"))).status).toBe(400);
		expect(await problem(await suggest(player(), bat("7"), 3))).toEqual([
			409,
			"BALANCE_CHANGED",
		]);
	});

	test("three open ones per player", async () => {
		const me = player();
		await suggested(bat("8"), me);
		await suggested(bat("7"), me);
		await suggested(bat("6"), me);
		expect(await places(me)).toEqual({ max: 3, open: 3 });
		expect(await problem(await suggest(me, bat("9")))).toEqual([
			409,
			"BALANCE_OPEN_LIMIT",
		]);
	});

	test("ten with Titan+, which stay open when it ends; staff have no limit", async () => {
		const id = String(new mongoose.Types.ObjectId());
		const me = site(id);
		await ProfileModel.create({
			name: "Plus",
			plusUntil: new Date(Date.now() + 60_000),
			steamId: "76561198000000077",
			userId: id,
		});
		expect(await places(me)).toEqual({ max: 10, open: 0 });
		await openMany(id, 9);
		await suggested(bat("8"), me);
		expect(await problem(await suggest(me, bat("9")))).toEqual([
			409,
			"BALANCE_OPEN_LIMIT",
		]);
		await ProfileModel.updateOne({ userId: id }, { plusUntil: new Date(0) });
		expect(await places(me)).toEqual({ max: 3, open: 10 });

		const staffId = String(new mongoose.Types.ObjectId());
		const staff = site(staffId, "mod");
		await openMany(staffId, 12);
		await suggested(bat("9"), staff);
		expect(await places(staff)).toEqual({ max: null, open: 13 });
		expect((await site(null).request("/places")).status).toBe(401);
	});
});

describe("your own suggestion", () => {
	test("an edit clears the votes, tells who voted and starts the vote again", async () => {
		const author = player();
		const voterId = String(new mongoose.Types.ObjectId());
		const made = await suggested(bat("8"), author);
		await vote(site(voterId), made.id, 1);
		await BalanceSuggestionModel.updateOne(
			{ _id: made.id },
			{ closesAt: new Date(Date.now() + 60_000) }
		);
		const res = await edit(author, made.id, bat("7"), "Still too strong");
		expect(res.status).toBe(200);
		const now = (await res.json()) as BalanceSuggestion;
		expect(now).toMatchObject({
			after: bat("7"),
			downvotes: 0,
			edited: {
				after: bat("8"),
				before: made.before,
				reason: "It is too strong",
			},
			editableUntil: made.editableUntil,
			reason: "Still too strong",
			status: "open",
			upvotes: 0,
		});
		expect(Date.parse(now.closesAt)).toBeGreaterThanOrEqual(
			Date.parse(made.closesAt)
		);
		expect(await BalanceVoteModel.countDocuments()).toBe(0);
		expect(
			await NotificationModel.countDocuments({ recipientId: voterId })
		).toBe(1);
		// The old change is free for others, the new one is taken.
		await suggested(bat("8"));
		expect((await suggest(player(), bat("7"))).status).toBe(409);
	});

	test("nobody else, not without a change, not to one that is open, not after 24 hours", async () => {
		const author = player();
		const { id } = await suggested(bat("8"), author);
		await suggested(bat("6"));
		expect(await problem(await edit(player(), id, bat("7")))).toEqual([
			403,
			"BALANCE_NOT_YOURS",
		]);
		expect(await problem(await edit(author, id, bat("8")))).toEqual([
			409,
			"BALANCE_SAME",
		]);
		expect(await problem(await edit(author, id, bat("6")))).toEqual([
			409,
			"BALANCE_SUGGESTED",
		]);
		await BalanceSuggestionModel.updateOne(
			{ _id: id },
			{ createdAt: new Date(Date.now() - 24 * 3_600_000 - 1000) }
		);
		expect(await problem(await edit(author, id, bat("7")))).toEqual([
			409,
			"BALANCE_EDIT_OVER",
		]);
		expect(await read(id)).toMatchObject({ after: bat("8"), edited: null });
	});

	test("taken back: the place and the change are free again", async () => {
		const author = player();
		const { id } = await suggested(bat("8"), author);
		const takeBack = (as: Site) => send(as, "DELETE", `/suggestions/${id}`);
		expect(await problem(await takeBack(player()))).toEqual([
			403,
			"BALANCE_NOT_YOURS",
		]);
		expect((await takeBack(author)).status).toBe(200);
		expect((await read(id)).status).toBe("withdrawn");
		expect(await places(author)).toEqual({ max: 3, open: 0 });
		expect(await problem(await takeBack(author))).toEqual([
			409,
			"BALANCE_VOTE_OVER",
		]);
		expect(await problem(await vote(player(), id, 1))).toEqual([
			409,
			"BALANCE_VOTE_OVER",
		]);
		await suggested(bat("8"));
	});
});

describe("voting", () => {
	test("one vote per player, changed and cleared; never on your own", async () => {
		const author = player();
		const voter = player();
		const { id } = await suggested(bat("8"), author);
		expect(await problem(await vote(author, id, 1))).toEqual([
			403,
			"BALANCE_OWN",
		]);
		const counts = async (value: number) => {
			const { downvotes, myVote, upvotes } = (await (
				await vote(voter, id, value)
			).json()) as BalanceVoteResult;
			return [upvotes, downvotes, myVote];
		};
		expect(await counts(1)).toEqual([1, 0, 1]);
		expect(await counts(1)).toEqual([1, 0, 1]);
		expect(await counts(-1)).toEqual([0, 1, -1]);
		expect((await vote(player(), id, 1)).status).toBe(200);
		expect(await counts(0)).toEqual([1, 0, 0]);
		expect(await BalanceVoteModel.countDocuments()).toBe(1);
	});

	test("the job ends votes that ran their time: passed or not", async () => {
		const good = await suggested(bat("8"));
		const few = await suggested(bat("7"));
		const against = await suggested(bat("6"));
		const running = await suggested(bat("5"));
		expect(await endVote(good.id, 6, 4)).toEqual({ closed: 1 });
		expect(await endVote(few.id, 9, 0)).toEqual({ closed: 1 });
		expect(await endVote(against.id, 5, 5)).toEqual({ closed: 1 });
		expect(await closeBalanceVotes()).toEqual({ closed: 0 });
		const states = await Promise.all(
			[good, few, against, running].map(
				async ({ id }) => (await read(id)).status
			)
		);
		expect(states).toEqual(["passed", "failed", "failed", "open"]);
		expect(
			await NotificationModel.countDocuments({ type: "balance.suggestion" })
		).toBe(3);
		expect(await problem(await vote(player(), good.id, 1))).toEqual([
			409,
			"BALANCE_VOTE_OVER",
		]);
		// A change that failed can be suggested again; one that waits cannot.
		await suggested(bat("7"));
		expect((await suggest(player(), bat("8"))).status).toBe(409);
	});
});

describe("staff", () => {
	test("their vote accepts a passed one: the next version, news and a log row", async () => {
		const { id } = await suggested();
		await expect(settleByVote(id)).rejects.toThrow("No open staff vote");
		await endVote(id, 10, 0);
		expect((await read(id)).status).toBe("passed");
		expect(await live()).toMatchObject({ version: 0 });

		await settleByVote(id);
		expect(attributesOf("x1000", await liveChanges(), BAT)).toEqual(bat("8"));
		expect(await read(id)).toMatchObject({
			accepted: null,
			status: "accepted",
			version: 1,
		});
		expect(await UpdateEntryModel.countDocuments()).toBe(1);
		expect(
			(await logMessages()).some((line) => line.includes("version 1"))
		).toBe(true);
		expect(await problem(await propose(id, bat("7"), 1))).toEqual([
			409,
			"BALANCE_DECIDED",
		]);
	});

	test("a change by staff goes live by their vote only", async () => {
		const save = (as: typeof admin) =>
			send(as, "POST", `${STAFF}/x1000`, {
				base: 0,
				changes: [{ attributes: bat("8"), id: BAT }],
				note: "",
			});
		expect((await save(mod)).status).toBe(403);
		const res = await save(admin);
		expect(res.status).toBe(201);
		const { reviewId } = (await res.json()) as { reviewId: string };
		expect(await live()).toMatchObject({ version: 0 });
		await settleByVote(reviewId, "decline", "The old values were fine.");
		expect(await live()).toMatchObject({ version: 0 });
		await expect(settleByVote(reviewId)).rejects.toThrow("No open staff vote");
	});

	test("only the voted change goes in; staff can set other values", async () => {
		const first = await suggested(bat("8"));
		const second = await suggested(bat("7"));
		await endVote(first.id, 10, 0);
		await endVote(second.id, 10, 0);
		// Staff changed the fire rate meanwhile.
		const saved = await send(admin, "POST", `${STAFF}/x1000`, {
			base: 0,
			changes: [{ attributes: bat("11", "0.5"), id: BAT }],
			note: "",
		});
		const { reviewId } = (await saved.json()) as { reviewId: string };
		await settleByVote(reviewId);
		expect(await live()).toMatchObject({ version: 1, voted: [] });
		await settleByVote(first.id);
		expect(attributesOf("x1000", await liveChanges(), BAT)).toEqual(
			bat("8", "0.5")
		);
		// Only a vote makes it one that players changed.
		expect(await live()).toMatchObject({ open: [], version: 2, voted: [BAT] });

		const other = bat("9", "0.5");
		expect((await propose(second.id, other, 2, mod)).status).toBe(403);
		expect(await problem(await propose(second.id, other, 0))).toEqual([
			409,
			"BALANCE_CHANGED",
		]);
		expect((await propose(second.id, other, 2)).status).toBe(200);
		expect((await read(second.id)).status).toBe("passed");
		await settleByVote(second.id);
		expect((await read(second.id)).accepted).toEqual(other);
	});

	test("a mod takes down an open one; a passed one is declined by the vote", async () => {
		const { id } = await suggested();
		const decline = (reason: string, which = id) =>
			send(mod, "POST", `${STAFF}/suggestions/${which}/decline`, { reason });
		expect((await decline(" ")).status).toBe(400);
		const res = await decline("Not this one");
		expect(res.status).toBe(200);
		expect((await res.json()) as BalanceSuggestion).toMatchObject({
			note: "Not this one",
			status: "declined",
			version: null,
		});
		expect((await logMessages()).at(-1)).toContain("Bat: Not this one");
		expect(await problem(await decline("Again"))).toEqual([
			409,
			"BALANCE_DECIDED",
		]);

		const passed = await suggested(bat("7"));
		await endVote(passed.id, 10, 0);
		expect(await problem(await decline("On my own", passed.id))).toEqual([
			409,
			"BALANCE_DECIDED",
		]);
		await settleByVote(passed.id, "decline", "Too weak after this.");
		expect(await read(passed.id)).toMatchObject({
			note: "Too weak after this.",
			status: "declined",
		});
		expect(await BalanceVersionModel.countDocuments()).toBe(0);
	});
});
