// The reactions of a whole page of replies are one indexed read, however many
// replies it has (#1235).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import {
	EmoteModel,
	ForumCommentModel,
	ForumCommentReactionModel,
	ForumThreadModel,
	mongoose,
	ProfileModel,
} from "@hype/db";
import { testDatabaseUrl } from "../../testing/db";
import { namespaceOf, profileOps } from "../../testing/profiler";
import { listComments } from "./comments";

const DB_URL = testDatabaseUrl("forum_reaction_groups");
const REPLIES = 30;
const PAGE = 20;
const authorId = new mongoose.Types.ObjectId();
const emoteId = new mongoose.Types.ObjectId();
const steamId = "76561198000000043";
let threadId = "";

beforeAll(async () => {
	await mongoose.connect(DB_URL, { autoIndex: true });
	await Promise.all(
		[
			ForumCommentModel,
			ForumCommentReactionModel,
			ForumThreadModel,
			ProfileModel,
		].map((m) => m.createCollection().then(() => m.syncIndexes()))
	);
	await ProfileModel.create({ name: "Reactor", steamId, userId: authorId });
	await EmoteModel.create({
		_id: emoteId,
		creatorId: authorId,
		image: "/emotes/smile.png",
		name: "smile",
		steamId,
	});
	const thread = await ForumThreadModel.create({
		authorId,
		message: "body",
		steamId,
		title: "Reactions",
	});
	threadId = String(thread._id);
	const replies = await ForumCommentModel.insertMany(
		Array.from({ length: REPLIES }, (_, i) => ({
			authorId,
			createdAt: new Date(Date.UTC(2026, 0, 1) + i * 1000),
			message: `reply ${i}`,
			steamId,
			threadId: thread._id,
		}))
	);
	await ForumCommentReactionModel.insertMany(
		replies.flatMap(({ _id }) =>
			[authorId, new mongoose.Types.ObjectId()].map((userId) => ({
				commentId: _id,
				emoteId,
				userId,
			}))
		)
	);
}, 60_000);

afterAll(async () => {
	await mongoose.connection.dropDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("the reactions of a page of replies", () => {
	// MongoDB may leave a busy moment out of its profile, so a read can be missing
	// from it: a miss is measured again, more than one read fails every time.
	test(
		"come from one indexed read of that page only",
		async () => {
			const { ops, result } = await profileOps(
				() => listComments(threadId, { id: String(authorId) }, { limit: PAGE }),
				{ ns: namespaceOf("forum_comment_reactions") }
			);
			expect(result.items).toHaveLength(PAGE);
			for (const { reactions } of result.items) {
				expect(reactions).toEqual([
					expect.objectContaining({ count: 2, mine: true }),
				]);
			}
			expect(ops).toHaveLength(1);
			expect(ops[0]?.planSummary).toContain("IXSCAN");
			expect(ops[0]?.docsExamined).toBeLessThanOrEqual(PAGE * 2);
		},
		{ retry: 2 }
	);
});
