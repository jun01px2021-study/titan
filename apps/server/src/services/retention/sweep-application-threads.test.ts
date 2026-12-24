// Staff applications whose conversation has a record of its own (#1629),
// against the local replica set: the application thread decides, not the
// support ticket it was, and both go with the application.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	ApplicationMessageModel,
	ApplicationThreadModel,
	type mongoose,
	StaffApplicationModel,
	SupportReplyModel,
	SupportTicketModel,
	TICKET_STATUS,
} from "@hype/db";

import { SERVER_TEST_DB_URL } from "../../testing/db";
import {
	decidedApplication,
	sweepApplications,
} from "./application-test-helpers";
import {
	closeRetentionDb,
	daysAgo,
	emptyCollections,
	insertApplication,
	insertReply,
	insertTicket,
	insertUser,
	openRetentionDb,
	type Player,
	remaining,
	SETUP_TIMEOUT_MS,
} from "./test-helpers";

beforeAll(() => openRetentionDb(SERVER_TEST_DB_URL), SETUP_TIMEOUT_MS);
afterAll(closeRetentionDb);
beforeEach(emptyCollections);

describe("a conversation with a record of its own (#1629)", () => {
	/** The ticket as an application thread too, and gone as a ticket if `move`. */
	async function copyTicket(
		ticketId: mongoose.Types.ObjectId,
		fields: Record<string, unknown> = {},
		move = false
	) {
		const ticket = await SupportTicketModel.collection.findOne({
			_id: ticketId,
		});
		await ApplicationThreadModel.collection.insertOne({
			...ticket,
			_id: ticketId,
			...fields,
		});
		if (move) {
			await SupportTicketModel.collection.deleteOne({ _id: ticketId });
		}
	}
	const addMessage = (ticketId: mongoose.Types.ObjectId, applicant: Player) =>
		ApplicationMessageModel.collection.insertOne({
			createdAt: daysAgo(1200),
			message: "accepted, welcome",
			staff: true,
			ticketId,
			userId: applicant.id,
		});

	test("it goes with its application and messages, its old ticket and replies too", async () => {
		const applicant = await insertUser();
		const fresh = await decidedApplication(applicant, 367);
		await copyTicket(fresh.ticketId, {}, true);
		await addMessage(fresh.ticketId, applicant);
		const copied = await decidedApplication(applicant, 367);
		await copyTicket(copied.ticketId);
		await addMessage(copied.ticketId, applicant);
		await insertReply(copied.ticketId, applicant);

		const dependents = {
			application_messages: 2,
			application_threads: 2,
			support_replies: 1,
			support_tickets: 1,
		};
		expect(await sweepApplications("count")).toMatchObject({
			dependents,
			wouldDelete: 2,
		});
		expect(await sweepApplications()).toMatchObject({ deleted: 2, dependents });
		const left = await Promise.all(
			[
				ApplicationMessageModel,
				ApplicationThreadModel,
				StaffApplicationModel,
				SupportReplyModel,
				SupportTicketModel,
			].map((model) => model.collection.countDocuments())
		);
		expect(left).toEqual([0, 0, 0, 0, 0]);
	});

	test("it decides, not its old ticket: reopened or closed later, the application stays", async () => {
		const applicant = await insertUser();
		const closedLately = await decidedApplication(applicant, 1200);
		await copyTicket(closedLately.ticketId, { updatedAt: daysAgo(30) });
		const other = await insertUser();
		const reopened = await decidedApplication(other, 1200);
		await copyTicket(reopened.ticketId, { status: TICKET_STATUS.userReply });
		await sweepApplications();
		const ids = [closedLately.ticketId, reopened.ticketId];
		expect(await remaining(ApplicationThreadModel, ids)).toEqual([true, true]);
		expect(await remaining(SupportTicketModel, ids)).toEqual([true, true]);
		expect(
			await remaining(StaffApplicationModel, [
				closedLately.applicationId,
				reopened.applicationId,
			])
		).toEqual([true, true]);
	});

	test("with a decision on record it goes when quiet, open or not; written lately it stays, whatever the old ticket says", async () => {
		const decided = { decidedAt: daysAgo(367), status: "accepted" };
		const open = { status: TICKET_STATUS.supportReply };
		// Each its own applicant: a conversation that holds one keeps all of theirs.
		const add = async (
			ticket: Record<string, unknown>,
			thread: Record<string, unknown>,
			move = false
		) => {
			const applicant = await insertUser();
			const ticketId = await insertTicket(applicant, {
				ref: { id: "moderator", type: "application" },
				updatedAt: daysAgo(1200),
				...ticket,
			});
			const id = await insertApplication(applicant, ticketId, 1200, decided);
			await copyTicket(ticketId, thread, move);
			return id;
		};
		const ids = [
			await add(open, {}, true),
			await add(open, {}),
			await add(open, { lastReplyAt: daysAgo(30) }),
			await add({}, { ...open, lastReplyAt: daysAgo(30) }, true),
		];
		await sweepApplications();
		expect(await remaining(StaffApplicationModel, ids)).toEqual([
			false,
			false,
			true,
			true,
		]);
		expect(await ApplicationThreadModel.collection.countDocuments()).toBe(2);
		expect(await SupportTicketModel.collection.countDocuments()).toBe(1);
	});
});
