// Public support topics (#166): which tickets can have one, that only what the
// owner picked is ever in it, the owner's and the staff's "private", and every
// other place a topic shows: search, page comments, notices, account deletion.
import {
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	canBePublicTopic,
	PUBLIC_TOPIC_CATEGORIES,
} from "@hype/contracts/support-topics";
import {
	mongoose,
	NotificationModel,
	SupportTicketModel,
	SupportTopicModel,
} from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { makeUser, setupTestDb } from "../commerce/test-helpers";
import { eraseAccount } from "../core/account-data/delete";
import { player } from "../farm/test-helpers";
import { addPageComment, listPageComments } from "../social/page-comments";
import { storeOf } from "./cases";
import {
	BAN_APPEAL_CATEGORY,
	categoryGroup,
	TICKET_CATEGORIES,
} from "./categories";
import { bulkTickets } from "./ticket-bulk";
import {
	type Actor,
	createUserTicket,
	getTicketThread,
	openTicket,
	replyToTicket,
} from "./tickets";
import { getTopic, listTopics, searchTopics } from "./topic-list";
import { moderateTopic, publishTopic, withdrawTopic } from "./topics";

setDefaultTimeout(60_000);
setupTestDb("support-topics");
beforeEach(async () => {
	await clearTestDatabase();
	await SupportTopicModel.createIndexes();
	await SupportTicketModel.createIndexes();
});

const actor = async (name = "Player", role = "user"): Promise<Actor> => {
	const who = await player();
	return { name, role, steamId: who.steamId, userId: who.id };
};
const mod = () => actor("Mod Secretname", "mod");

const body = {
	category: "General",
	message: "How do I change my flag?",
	subject: "Flag question",
};

/** A ticket with a player's reply and a staff reply. */
async function conversation(owner: Actor, staff: Actor) {
	const { number } = await createUserTicket(owner, body);
	const mine = await replyToTicket(number, owner, "PRIVATE my email is x");
	const answer = await replyToTicket(number, staff, "Open your settings", {
		asStaff: true,
	});
	return { answer: answer.replyId, mine: mine.replyId, number };
}

const publicNumbers = async (q?: string) =>
	(await listTopics({ q })).items.map((item) => item.number);
const status = (code: number) => ({ status: code });
const notices = async (who: Actor) =>
	(
		await NotificationModel.find({
			recipientId: who.userId,
			type: { $regex: "^support\\.topic\\." },
		})
			.sort("_id")
			.lean()
	).map((n) => ({ message: n.message, type: n.type }));

describe("which tickets can be public", () => {
	test("only the listed categories", () => {
		expect(TICKET_CATEGORIES.filter(canBePublicTopic).sort()).toEqual([
			"Forum",
			"General",
			"Servers",
			"Website",
		]);
		for (const category of PUBLIC_TOPIC_CATEGORIES) {
			expect(categoryGroup(category)).toBe("general");
			expect(storeOf(category).kind).toBe("ticket");
		}
		for (const category of [
			BAN_APPEAL_CATEGORY,
			"Cheating",
			"General Bug",
			"Applying for Staff Position",
			"A category of tomorrow",
			"general",
			"",
		]) {
			expect(canBePublicTopic(category)).toBe(false);
		}
	});

	test("every other category is refused, opened public or made public later", async () => {
		const owner = await actor();
		const refused = TICKET_CATEGORIES.filter((c) => !canBePublicTopic(c));
		expect(refused.length).toBeGreaterThan(0);
		for (const category of refused) {
			// biome-ignore lint/performance/noAwaitInLoops: one category after the other
			await expect(
				createUserTicket(owner, { ...body, category, public: true })
			).rejects.toMatchObject({ code: "TOPIC_CATEGORY", status: 400 });
			const { number } = await createUserTicket(owner, { ...body, category });
			await expect(publishTopic(number, owner, [])).rejects.toMatchObject({
				code: "TOPIC_CATEGORY",
				status: 400,
			});
			expect((await getTicketThread(number, owner)).topic).toBeNull();
		}
		expect(await SupportTopicModel.countDocuments()).toBe(0);
		// A refused public ticket was not opened as a private one either.
		expect(await publicNumbers()).toEqual([]);
	});

	test("a ticket that points at a report or an order stays private", async () => {
		const owner = await actor();
		const ticket = await openTicket({
			actor: owner,
			...body,
			ref: { id: "1", type: "startup_order" },
		});
		await expect(publishTopic(ticket.number, owner, [])).rejects.toMatchObject(
			status(400)
		);
	});
});

describe("what is public", () => {
	test("a ticket is private until its owner says yes, and only they can", async () => {
		const owner = await actor();
		const staff = await mod();
		const { number } = await conversation(owner, staff);
		expect((await getTicketThread(number, owner)).topic).toEqual({
			canPublish: true,
			current: null,
		});
		await expect(getTopic(number, null)).rejects.toMatchObject(status(404));
		const others = [await actor("Other"), staff, await mod()];
		for (const other of others) {
			// biome-ignore lint/performance/noAwaitInLoops: one person after the other
			await expect(publishTopic(number, other, [])).rejects.toMatchObject(
				status(404)
			);
			await expect(withdrawTopic(number, other)).rejects.toMatchObject(
				status(404)
			);
		}
		await expect(moderateTopic(number, staff, "show")).rejects.toMatchObject(
			status(404)
		);
		expect(await SupportTopicModel.countDocuments()).toBe(0);
	});

	test("only the picked replies, and nothing that says who answered", async () => {
		const owner = await actor();
		const staff = await mod();
		const { answer, mine, number } = await conversation(owner, staff);
		await SupportTicketModel.updateOne(
			{ number },
			{ $set: { assigneeId: staff.userId, tags: ["secret-tag"] } }
		);
		expect(await publishTopic(number, owner, [answer, answer])).toEqual({
			locked: false,
			number,
			shared: true,
			visibility: "public",
		});
		const topic = await getTopic(number, null);
		expect(topic).toMatchObject({
			answered: true,
			category: "General",
			title: "Flag question",
		});
		expect(topic.excerpt).toContain("How do I change my flag?");
		expect(topic.posts.map((post) => post.staff)).toEqual([false, true]);
		const ticketId = String(
			(await SupportTicketModel.findOne({ number }).lean())?._id
		);
		const listed = await listTopics({});
		for (const answerText of [JSON.stringify(topic), JSON.stringify(listed)]) {
			for (const secret of [
				"PRIVATE",
				"Secretname",
				staff.userId,
				String(staff.steamId),
				"secret-tag",
				answer,
				mine,
				ticketId,
			]) {
				expect(answerText).not.toContain(secret);
			}
		}
	});

	test("a later reply stays private until it is picked", async () => {
		const owner = await actor();
		const staff = await mod();
		const { answer, number } = await conversation(owner, staff);
		await publishTopic(number, owner, [answer]);
		const later = await replyToTicket(number, staff, "LATER words", {
			asStaff: true,
		});
		expect((await getTopic(number, null)).posts).toHaveLength(2);
		expect(await publicNumbers("LATER")).toEqual([]);
		await publishTopic(number, owner, [later.replyId]);
		const topic = await getTopic(number, null);
		expect(topic.posts.at(-1)?.html).toContain("LATER words");
		// Left out this time, so no longer public.
		expect(JSON.stringify(topic)).not.toContain("Open your settings");
	});

	test("a reply of another ticket is refused", async () => {
		const owner = await actor();
		const staff = await mod();
		const first = await conversation(owner, staff);
		const second = await conversation(await actor("Other"), staff);
		await expect(
			publishTopic(first.number, owner, [first.answer, second.mine])
		).rejects.toMatchObject({ code: "TOPIC_REPLY", status: 400 });
		await expect(getTopic(first.number, null)).rejects.toMatchObject(
			status(404)
		);
	});

	test("opened as public: ticket and topic at once, with its text only", async () => {
		const owner = await actor();
		const { number } = await createUserTicket(owner, { ...body, public: true });
		expect((await getTopic(number, null)).posts).toHaveLength(1);
		expect((await getTicketThread(number, owner)).topic).toEqual({
			canPublish: true,
			current: {
				locked: false,
				number,
				replyIds: [],
				shared: true,
				visibility: "public",
			},
		});
		for (const no of [undefined, false]) {
			// biome-ignore lint/performance/noAwaitInLoops: one ticket after the other
			const ticket = await createUserTicket(owner, { ...body, public: no });
			await expect(getTopic(ticket.number, null)).rejects.toMatchObject(
				status(404)
			);
		}
	});

	test("two first clicks at once make one topic", async () => {
		const owner = await actor();
		const { answer, number } = await conversation(owner, await mod());
		const states = await Promise.all([
			publishTopic(number, owner, [answer]),
			publishTopic(number, owner, [answer]),
		]);
		expect(states.map((s) => s.visibility)).toEqual(["public", "public"]);
		expect(await SupportTopicModel.countDocuments()).toBe(1);
	});
});

describe("private again", () => {
	test("the owner takes it back and can share it again", async () => {
		const owner = await actor();
		const { number } = await createUserTicket(owner, { ...body, public: true });
		expect((await withdrawTopic(number, owner)).visibility).toBe("withdrawn");
		expect((await withdrawTopic(number, owner)).visibility).toBe("withdrawn");
		await expect(getTopic(number, null)).rejects.toMatchObject(status(404));
		await expect(getTopic(number, await actor("Other"))).rejects.toMatchObject(
			status(404)
		);
		expect(await publicNumbers()).toEqual([]);
		expect(await searchTopics("flag question", 5)).toEqual([]);
		expect((await getTopic(number, owner)).visibility).toBe("withdrawn");
		expect((await publishTopic(number, owner, [])).visibility).toBe("public");
	});

	test("the owner can take it back when the ticket is gone", async () => {
		const owner = await actor();
		const { number } = await createUserTicket(owner, { ...body, public: true });
		await SupportTicketModel.deleteOne({ number });
		expect((await withdrawTopic(number, owner)).visibility).toBe("withdrawn");
	});

	test("staff make it private: the owner cannot make it public again", async () => {
		const owner = await actor();
		const staff = await mod();
		const { number } = await createUserTicket(owner, { ...body, public: true });
		expect((await moderateTopic(number, staff, "hide")).visibility).toBe(
			"hidden"
		);
		await moderateTopic(number, staff, "hide"); // twice: one notice
		await expect(publishTopic(number, owner, [])).rejects.toMatchObject({
			code: "TOPIC_STAFF_PRIVATE",
			status: 409,
		});
		await expect(getTopic(number, null)).rejects.toMatchObject(status(404));
		expect(await publicNumbers()).toEqual([]);
		expect((await getTopic(number, owner)).visibility).toBe("hidden");
		expect((await getTopic(number, staff)).visibility).toBe("hidden");
		expect((await getTicketThread(number, owner)).topic?.canPublish).toBe(
			false
		);
		expect((await moderateTopic(number, staff, "show")).visibility).toBe(
			"public"
		);
		const sent = await notices(owner);
		expect(sent.map((n) => n.type)).toEqual([
			"support.topic.hidden",
			"support.topic.shown",
		]);
		for (const { message } of sent) {
			expect(message).not.toContain("Flag");
			expect(message).not.toContain(staff.name);
		}
	});

	test("staff never undo the owner's no, not even one said while hidden", async () => {
		const owner = await actor();
		const staff = await mod();
		const { number } = await createUserTicket(owner, { ...body, public: true });
		await moderateTopic(number, staff, "hide");
		expect((await withdrawTopic(number, owner)).visibility).toBe("hidden");
		expect((await moderateTopic(number, staff, "show")).visibility).toBe(
			"withdrawn"
		);
		await expect(getTopic(number, null)).rejects.toMatchObject(status(404));
	});

	test("hide and publish at once: it always ends private", async () => {
		const owner = await actor();
		const staff = await mod();
		const { answer, number } = await conversation(owner, staff);
		await publishTopic(number, owner, []);
		await Promise.allSettled([
			publishTopic(number, owner, [answer]),
			moderateTopic(number, staff, "hide"),
			publishTopic(number, owner, []),
		]);
		expect((await getTopic(number, staff)).visibility).toBe("hidden");
		await expect(getTopic(number, null)).rejects.toMatchObject(status(404));
	});
});

describe("where a topic shows", () => {
	test("the list and the site search find public words only", async () => {
		const owner = await actor();
		const staff = await mod();
		const { answer, number } = await conversation(owner, staff);
		await createUserTicket(owner, { ...body, subject: "Flag, kept private" });
		await publishTopic(number, owner, [answer]);
		expect(await publicNumbers()).toEqual([number]);
		expect(await publicNumbers("settings flag")).toEqual([number]);
		expect(await publicNumbers(`#${number}`)).toEqual([number]);
		expect(await publicNumbers("email")).toEqual([]);
		expect(await publicNumbers(".*")).toEqual([]);
		expect((await listTopics({ category: "Forum" })).total).toBe(0);
		expect(await searchTopics("flag", 5)).toMatchObject([
			{
				description: "General",
				href: `/support/topics/${number}`,
				title: "Flag question",
			},
		]);
		expect(await searchTopics("email", 5)).toEqual([]);
		expect(await searchTopics(" ", 5)).toEqual([]);
	});

	test("comments: anyone on a public topic, nobody on a locked or private one", async () => {
		const owner = await actor("Owner");
		const staff = await mod();
		const ann = await player();
		const viewer = { ...ann, name: "Ann", role: "user" };
		const { number } = await createUserTicket(owner, { ...body, public: true });
		const id = String(number);
		await addPageComment(viewer, "topic", id, "Same question here");
		expect((await listPageComments("topic", id, null)).items).toHaveLength(1);
		expect((await listTopics({})).items[0]?.commentCount).toBe(1);
		const heard = await NotificationModel.find({
			recipientId: owner.userId,
		}).lean();
		expect(heard).toHaveLength(1);
		expect(heard[0]?.message).not.toContain("Flag question");

		await moderateTopic(number, staff, "lock");
		await expect(
			addPageComment(viewer, "topic", id, "Again")
		).rejects.toMatchObject({ code: "COMMENTS_CLOSED" });
		expect((await listPageComments("topic", id, null)).items).toHaveLength(1);
		await moderateTopic(number, staff, "unlock");
		await addPageComment(viewer, "topic", id, "Thanks");

		await moderateTopic(number, staff, "hide");
		for (const who of [null, viewer]) {
			// biome-ignore lint/performance/noAwaitInLoops: one reader after the other
			await expect(listPageComments("topic", id, who)).rejects.toMatchObject(
				status(404)
			);
		}
		await expect(
			addPageComment(viewer, "topic", id, "Still here?")
		).rejects.toMatchObject(status(404));
	});

	test("deleting the ticket or the account deletes the topic", async () => {
		const owner = await actor();
		const admin = await actor("Admin", "admin");
		const first = await createUserTicket(owner, { ...body, public: true });
		const second = await createUserTicket(owner, { ...body, public: true });
		const kept = await createUserTicket(await actor("Other"), {
			...body,
			public: true,
		});
		await bulkTickets(admin, { action: "delete", numbers: [first.number] });
		expect(await SupportTopicModel.exists({ number: first.number })).toBeNull();

		const tally = await eraseAccount({
			steamId: String(owner.steamId),
			userId: new mongoose.Types.ObjectId(owner.userId),
		});
		expect(tally.deleted.support_topics).toBe(1);
		expect(
			await SupportTopicModel.exists({ number: second.number })
		).toBeNull();
		expect(await publicNumbers()).toEqual([kept.number]);
	});

	test("a row without a clear yes is private", async () => {
		const userId = await makeUser();
		const base = {
			category: "General",
			createdAt: new Date(),
			posts: [],
			title: "Odd",
			userId,
		};
		await SupportTopicModel.collection.insertMany([
			{ ...base, number: 1, ticketId: new mongoose.Types.ObjectId() },
			{
				...base,
				number: 2,
				shared: true,
				ticketId: new mongoose.Types.ObjectId(),
			},
			{
				...base,
				hidden: false,
				number: 3,
				ticketId: new mongoose.Types.ObjectId(),
			},
		]);
		expect(await publicNumbers()).toEqual([]);
		for (const number of [1, 2, 3]) {
			// biome-ignore lint/performance/noAwaitInLoops: one topic after the other
			await expect(getTopic(number, null)).rejects.toMatchObject(status(404));
		}
	});
});
