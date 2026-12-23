// Reported comments fold (#201): who sees a reported comment folded, and
// staff showing it again.
// bun test apps/server/src/services/support  (local replica set, throwaway db)
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import type { CommentReportType } from "@hype/contracts/support";
import { mongoose, SupportTicketModel, TICKET_STATUS } from "@hype/db";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { commentFolds, FOLD_FOR_ALL_AT, withFolds } from "./reported-comments";
import { restoreReportedComment } from "./submissions";
import { type Actor, closeTicket, openTicket } from "./tickets";

const DB_URL = process.env.SUPPORT_TEST_DATABASE_URL ?? SERVER_TEST_DB_URL;

setDefaultTimeout(60_000);

const oid = () => new mongoose.Types.ObjectId().toHexString();
const actor = (role = "user", name = "Player"): Actor => ({
	name,
	role,
	steamId: null,
	userId: oid(),
});

const report = async (
	by: Actor,
	id: string,
	type: CommentReportType = "comment"
) => {
	const ticket = await openTicket({
		actor: by,
		category: "Report Comment",
		message: "spam",
		ref: { id, type },
		subject: `Comment ${id}`,
	});
	return ticket.number;
};

beforeAll(async () => {
	process.env.NODE_ENV = "test";
	await mongoose.connect(DB_URL);
	await resetTestDatabase();
	await SupportTicketModel.createIndexes();
}, 120_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

/** The fold of comment `id` by `author` for `viewer`. */
const foldOf = async (
	type: CommentReportType,
	id: string,
	author: Actor,
	viewer: Actor | null
) => {
	const comments = [{ authorId: author.userId, id }];
	const folds = await commentFolds(type, comments, viewer?.userId ?? null);
	return folds.get(id);
};

describe("reported comments", () => {
	test("folds for the reporter only, never for the author", async () => {
		const author = actor();
		const reporter = actor();
		const other = actor();
		const id = oid();
		const number = await report(reporter, id);

		expect(await foldOf("comment", id, author, reporter)).toBe("reported");
		expect(await foldOf("comment", id, author, other)).toBeUndefined();
		expect(await foldOf("comment", id, author, null)).toBeUndefined();
		// Another comment type with the same id is a different comment.
		expect(await foldOf("forum_comment", id, author, reporter)).toBeUndefined();

		// Still folded for the reporter after staff close it without restoring.
		await closeTicket(number, actor("mod", "Mod"), { asStaff: true });
		expect(await foldOf("comment", id, author, reporter)).toBe("reported");

		// The author reporting their own comment does not fold it for them.
		await report(author, id);
		expect(await foldOf("comment", id, author, author)).toBeUndefined();
	});

	test(`folds for everyone at ${FOLD_FOR_ALL_AT} open reports`, async () => {
		const author = actor();
		const id = oid();
		const reporters = Array.from({ length: FOLD_FOR_ALL_AT }, () => actor());
		const numbers = await Promise.all(
			reporters.map((r) => report(r, id, "forum_comment"))
		);
		const viewer = actor();
		const items = [{ author: { id: author.userId }, body: "x", id }];

		const [folded] = await withFolds("forum_comment", items, viewer.userId);
		expect(folded?.fold).toBe("reviewing");
		const [anon] = await withFolds("forum_comment", items, null);
		expect(anon?.fold).toBe("reviewing");
		const [own] = await withFolds("forum_comment", items, author.userId);
		expect(own?.fold).toBeUndefined();
		// A comment whose author is gone folds like any other.
		const [gone] = await withFolds(
			"forum_comment",
			[{ author: null, id }],
			null
		);
		expect(gone?.fold).toBe("reviewing");

		// One report closed: below the threshold, it shows again for others.
		const [first] = numbers;
		if (first === undefined) {
			throw new Error("no report");
		}
		await closeTicket(first, actor("mod", "Mod"), { asStaff: true });
		const [after] = await withFolds("forum_comment", items, viewer.userId);
		expect(after?.fold).toBeUndefined();
	});

	test("staff restore closes the report and shows it to everyone", async () => {
		const author = actor();
		const id = oid();
		const reporters = Array.from({ length: FOLD_FOR_ALL_AT }, () => actor());
		const numbers = await Promise.all(
			reporters.map((r) => report(r, id, "profile_comment"))
		);
		const [first] = numbers;
		const [reporter] = reporters;
		if (first === undefined || !reporter) {
			throw new Error("no report");
		}

		const res = await restoreReportedComment(first, actor("mod", "Mod"));
		expect(res.restored).toBe(FOLD_FOR_ALL_AT);
		expect(res.status).toBe(TICKET_STATUS.closed);
		const ticket = await SupportTicketModel.findOne({ number: first }).lean();
		expect(ticket?.status).toBe(TICKET_STATUS.closed);

		const folds = [
			await foldOf("profile_comment", id, author, reporter),
			await foldOf("profile_comment", id, author, actor()),
		];
		expect(folds).toEqual([undefined, undefined]);

		// Idempotent: a second restore changes nothing.
		const again = await restoreReportedComment(first, actor("mod", "Mod"));
		expect(again.restored).toBe(0);
	});

	test("restore refuses tickets that are not comment reports", async () => {
		const ticket = await openTicket({
			actor: actor(),
			category: "General",
			message: "help",
			subject: "Help",
		});
		await expect(
			restoreReportedComment(ticket.number, actor("mod", "Mod"))
		).rejects.toMatchObject({ code: "NOT_A_COMMENT_REPORT" });
	});
});
