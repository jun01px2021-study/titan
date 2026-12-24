// Decided ban appeals, 731 days after the decision, against the local replica
// set: what goes with one, and which appeals stay whatever their age. Above
// all, an appeal never goes while it is open or its ban is active, also when
// that changes between the sweep's read and its delete.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	BanAppealMessageModel,
	BanAppealModel,
	BanReviewModel,
	mongoose,
} from "@hype/db";

import { SERVER_TEST_DB_URL } from "../../testing/db";
import { decidedAppealRule } from "./appeal-rule";
import type { RuleContext } from "./rule";
import { runRetention } from "./sweep";
import {
	closeRetentionDb,
	daysAgo,
	emptyCollections,
	insertAppeal,
	insertAppealMessage,
	insertBan,
	insertOpenTicket,
	insertUser,
	newSteamId,
	openRetentionDb,
	SETUP_TIMEOUT_MS,
	stillThere,
} from "./test-helpers";

type Id = mongoose.Types.ObjectId;

/** Run only the appeal rule; its outcome. */
async function sweepAppeals(mode: "count" | "delete" = "delete") {
	const report = await runRetention({
		limits: { pauseMs: 0 },
		mode,
		rules: [decidedAppealRule],
	});
	return "collections" in report ? report.collections[0] : undefined;
}

const isThere = (id: Id) => stillThere(BanAppealModel, id);
/** For each appeal, whether it is still there. */
const areThere = (rows: readonly { id: Id }[]) =>
	Promise.all(rows.map(({ id }) => isThere(id)));

/** The staff vote on appeal `number`. */
async function insertReview(
	userId: Id,
	number: number,
	fields: Record<string, unknown> = {}
): Promise<Id> {
	const _id = new mongoose.Types.ObjectId();
	await BanReviewModel.collection.insertOne({
		_id,
		kind: "appeal",
		outcome: "uphold",
		requestReason: "please unban me",
		status: "decided",
		ticketNumber: number,
		userId,
		...fields,
	});
	return _id;
}

/** The delete step alone, as if the sweep had already picked `ids`. */
async function removeNow(ids: Id[]): Promise<number | undefined> {
	const cutoff = daysAgo(decidedAppealRule.days);
	const ctx: RuleContext = {
		cutoff,
		holds: {
			activeBans: 0,
			names: new Set(),
			openTickets: 0,
			steamIds: new Set(),
			userIds: new Set(),
		},
		now: new Date(),
	};
	const result = await decidedAppealRule.remove?.(
		ids,
		decidedAppealRule.expired(cutoff),
		ctx
	);
	return result?.deleted;
}

beforeAll(() => openRetentionDb(SERVER_TEST_DB_URL), SETUP_TIMEOUT_MS);
afterAll(closeRetentionDb);
beforeEach(emptyCollections);

describe("decided over 731 days ago", () => {
	test("the appeal goes with its messages, and its text leaves the staff vote", async () => {
		const player = await insertUser();
		const appeal = await insertAppeal(player, 732);
		await insertAppealMessage(appeal.id, player);
		await insertAppealMessage(appeal.id, player);
		const review = await insertReview(player.id, appeal.number);
		expect(await sweepAppeals("count")).toMatchObject({
			dependents: { ban_appeal_messages: 2 },
			wouldDelete: 1,
		});
		expect(await isThere(appeal.id)).toBe(true);
		expect(await sweepAppeals()).toMatchObject({
			collection: "ban_appeals",
			deleted: 1,
			dependents: { ban_appeal_messages: 2 },
		});
		expect(await isThere(appeal.id)).toBe(false);
		expect(await BanAppealMessageModel.collection.countDocuments()).toBe(0);
		expect(
			await BanReviewModel.collection.findOne({ _id: review })
		).toMatchObject({
			outcome: "uphold",
			requestReason: null,
			ticketNumber: null,
		});
	});

	test("every decision counts, and so does a copied appeal without a date", async () => {
		const player = await insertUser();
		const rows = [
			await insertAppeal(player, 732, { status: "accepted" }),
			await insertAppeal(player, 732, { status: "shortened" }),
			await insertAppeal(player, 732, { status: "denied" }),
			await insertAppeal(player, 732, { decidedAt: null }),
		];
		await sweepAppeals();
		expect(await areThere(rows)).toEqual([false, false, false, false]);
	});

	test("an expired or lifted ban does not keep it", async () => {
		const player = await insertUser();
		await insertBan(player, { expiresAt: daysAgo(800), permanent: false });
		await insertBan(player, { revokedAt: daysAgo(800) });
		const appeal = await insertAppeal(player);
		await sweepAppeals();
		expect(await isThere(appeal.id)).toBe(false);
	});

	test("the other appeals, their messages and votes are left alone", async () => {
		const player = await insertUser();
		await insertAppeal(player);
		const kept = await insertAppeal(player, 100);
		const message = await insertAppealMessage(kept.id, player);
		const review = await insertReview(player.id, kept.number);
		await sweepAppeals();
		expect(await isThere(kept.id)).toBe(true);
		expect(await stillThere(BanAppealMessageModel, message)).toBe(true);
		expect(
			await BanReviewModel.collection.findOne({ _id: review })
		).toMatchObject({
			requestReason: "please unban me",
			ticketNumber: kept.number,
		});
	});
});

describe("the 731 days run from the decision", () => {
	test("an old appeal decided or last answered inside them stays", async () => {
		const player = await insertUser();
		const rows = [
			await insertAppeal(player, 730),
			await insertAppeal(player, 1200, { decidedAt: daysAgo(730) }),
			await insertAppeal(player, 1200, { lastMessageAt: daysAgo(730) }),
			await insertAppeal(player, 1200, {
				decidedAt: null,
				updatedAt: daysAgo(730),
			}),
		];
		await sweepAppeals();
		expect(await areThere(rows)).toEqual([true, true, true, true]);
	});
});

describe("never deleted, whatever the age", () => {
	test("an open appeal, or one without a status", async () => {
		const rows = [
			await insertAppeal(await insertUser(), 3000, {
				decidedAt: null,
				status: "new",
			}),
			await insertAppeal(await insertUser(), 3000, {
				decidedAt: null,
				status: "reviewing",
			}),
			await insertAppeal(await insertUser(), 3000, {
				decidedAt: null,
				status: null,
			}),
		];
		await sweepAppeals();
		expect(await areThere(rows)).toEqual([true, true, true]);
	});

	test("while the player has an active ban: permanent, timed, on one server, or only on the account", async () => {
		const permanent = await insertUser();
		await insertBan(permanent);
		const timed = await insertUser();
		await insertBan(timed, { expiresAt: daysAgo(-1), permanent: false });
		const oneServer = await insertUser();
		await insertBan(oneServer, { servers: ["server-1"] });
		const onAccount = await insertUser({ banExpires: null, banned: true });
		const rows = [
			await insertAppeal(permanent, 3000),
			await insertAppeal(timed, 3000),
			await insertAppeal(oneServer, 3000),
			await insertAppeal(onAccount, 3000),
		];
		await sweepAppeals();
		expect(await areThere(rows)).toEqual([true, true, true, true]);
	});

	test("while the ban it was about is active, even when that ban names another account", async () => {
		const player = await insertUser();
		const banId = new mongoose.Types.ObjectId();
		await insertBan({ steamId: newSteamId() }, { _id: banId });
		const appeal = await insertAppeal(player, 3000, { ban: { banId } });
		await sweepAppeals();
		expect(await isThere(appeal.id)).toBe(true);
	});

	test("while the player has an open ticket", async () => {
		const player = await insertUser();
		await insertOpenTicket(player, 5);
		const appeal = await insertAppeal(player, 3000);
		await sweepAppeals();
		expect(await isThere(appeal.id)).toBe(true);
	});

	test("while it names a banned player, in its text or a message", async () => {
		const banned = await insertUser();
		await insertBan(banned);
		const player = await insertUser();
		const inText = await insertAppeal(player, 3000, {
			message: `it was ${banned.steamId}`,
		});
		const inMessage = await insertAppeal(player, 3000);
		await insertAppealMessage(inMessage.id, player, `see ${banned.steamId}`);
		await sweepAppeals();
		expect(await areThere([inText, inMessage])).toEqual([true, true]);
	});

	test("while its staff vote is open", async () => {
		const player = await insertUser();
		const appeal = await insertAppeal(player, 3000);
		await insertReview(player.id, appeal.number, { status: "open" });
		await sweepAppeals();
		expect(await isThere(appeal.id)).toBe(true);
	});
});

describe("a change between the sweep's read and its delete", () => {
	test("a reopened appeal, a new ban or a new vote keeps the appeal", async () => {
		const reopened = await insertAppeal(await insertUser());
		const bannedPlayer = await insertUser();
		const banned = await insertAppeal(bannedPlayer);
		const accountPlayer = await insertUser({ banned: true });
		const onAccount = await insertAppeal(accountPlayer);
		const voter = await insertUser();
		const voting = await insertAppeal(voter);
		const free = await insertAppeal(await insertUser());
		await BanAppealModel.collection.updateOne(
			{ _id: reopened.id },
			{ $set: { decidedAt: null, status: "reviewing" } }
		);
		await insertBan(bannedPlayer);
		await insertReview(voter.id, voting.number, { status: "open" });
		const rows = [reopened, banned, onAccount, voting, free];
		expect(await removeNow(rows.map(({ id }) => id))).toBe(1);
		expect(await areThere(rows)).toEqual([true, true, true, true, false]);
	});
});
