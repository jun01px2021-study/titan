// bun test apps/server/src/services/support/card-designer-application.test.ts
// Card designer applications (#897): any signed-in player may apply, the
// ticket lands in the applications queue with no public candidacy, and
// "Accept as card designer" gives the Card Designer title and posts the brief.
// Runs against the local replica set (transactions) in a throwaway database,
// like hero-application.test.ts.
import {
	afterAll,
	beforeAll,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	CARD_DESIGNER_DEADLINE_LABEL,
	CARD_DESIGNER_TITLE_KEY,
} from "@hype/contracts/card-designers";
import { questionsOf } from "@hype/contracts/staff-application-questions";
import {
	ApplicationMessageModel,
	ApplicationThreadModel,
	mongoose,
	ProfileModel,
	StaffApplicationModel,
	TICKET_STATUS,
	TitleGrantModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { activeTitleKeys } from "../titles/grants";
import { categoryGroup } from "./categories";
import { SupportError } from "./errors";
import {
	acceptCardDesigner,
	applicationOverview,
	getCardDesignerReview,
	listCandidates,
	type StaffApplicationInput,
	staffApplicationMarkdown,
	submitStaffApplication,
} from "./submissions";
import type { Actor } from "./tickets";

const DB_URL = process.env.SUPPORT_TEST_DATABASE_URL ?? SERVER_TEST_DB_URL;
setDefaultTimeout(60_000);

let seq = 0;
/** A brand new signed-in player: no playtime, account made today. */
async function player(role = "user"): Promise<Actor> {
	seq += 1;
	const userId = new mongoose.Types.ObjectId();
	const steamId = `7656119800200${String(seq).padStart(4, "0")}`;
	await ProfileModel.create({ name: `D${seq}`, steamId, userId });
	return { name: `D${seq}`, role, steamId, userId: userId.toHexString() };
}

/** Every card designer question answered; the form still sends a pitch. */
const designerInput = (): StaffApplicationInput => ({
	answers: Object.fromEntries(
		questionsOf("card-designer").map((q) => [
			q.key,
			q.kind === "url" ? "https://example.com/art" : `answer to ${q.key}`,
		])
	),
	availability: null,
	listed: true,
	pitch: "Vote for my card!",
});

const code = async (p: Promise<unknown>) => {
	try {
		await p;
		return null;
	} catch (e) {
		return e instanceof SupportError ? e.code : String(e);
	}
};

beforeAll(async () => {
	process.env.NODE_ENV = "test";
	await mongoose.connect(DB_URL);
	await resetTestDatabase();
	await Promise.all(
		[
			ProfileModel,
			StaffApplicationModel,
			ApplicationMessageModel,
			ApplicationThreadModel,
			TitleGrantModel,
		].map((m) => m.createIndexes())
	);
}, 120_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("a card designer application", () => {
	test("any signed-in player may apply, staff included", async () => {
		for (const role of ["user", "mod"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one player at a time keeps the cases readable
			const state = (await applicationOverview(await player(role))).positions[
				"card-designer"
			];
			expect(state).toMatchObject({ canApply: true, reason: null });
		}
	});

	test("opens a Card designer ticket in the applications queue, off the candidate board", async () => {
		const user = await player();
		const res = await submitStaffApplication(
			user,
			"card-designer",
			designerInput()
		);
		expect(res.candidateId).toBeNull();
		const ticket = await ApplicationThreadModel.findOne({
			number: res.number,
		}).lean();
		expect(ticket?.category).toBe("Card designer Application");
		expect(ticket?.ref).toEqual({ id: "card-designer", type: "application" });
		expect(categoryGroup("Card designer Application")).toBe("applications");
		const row = await StaffApplicationModel.findOne({
			ticketId: ticket?._id,
		}).lean();
		expect(row?.position).toBe("card-designer");
		expect(row?.listed).toBe(false);
		expect(row?.pitch).toBe("");
		expect(
			(await listCandidates(null)).items.some((c) => c.id === String(row?._id))
		).toBe(false);
		expect(
			await code(submitStaffApplication(user, "card-designer", designerInput()))
		).toBe("APPLICATION_PENDING");
	});

	test("the ticket has the art answers and no pitch or availability", () => {
		const md = staffApplicationMarkdown(
			"card-designer",
			designerInput(),
			"7656",
			"abc"
		);
		expect(md).toContain("#### Your art");
		expect(md).toContain("https://example.com/art");
		expect(md).not.toContain("Public pitch");
		expect(md).not.toContain("Available on");
	});
});

describe("accepting a card designer", () => {
	test("gives the title once and sends the brief on the ticket", async () => {
		const user = await player();
		const admin = await player("admin");
		const { number } = await submitStaffApplication(
			user,
			"card-designer",
			designerInput()
		);
		expect((await getCardDesignerReview(number)).status).toBe("pending");
		expect(await code(acceptCardDesigner(number, user))).toBe("FORBIDDEN");

		const review = await acceptCardDesigner(number, admin);
		expect(review.status).toBe("accepted");
		expect(review.acceptedBy?.id).toBe(admin.userId);
		expect(await activeTitleKeys(user.userId)).toContain(
			CARD_DESIGNER_TITLE_KEY
		);

		const ticket = await ApplicationThreadModel.findOne({ number }).lean();
		const replies = await ApplicationMessageModel.find({
			ticketId: ticket?._id,
		}).lean();
		const brief = replies.find((r) => r.staff)?.message ?? "";
		expect(brief).toContain("1188x1716");
		expect(brief).toContain("2 Jokers");
		expect(brief).toContain(CARD_DESIGNER_DEADLINE_LABEL);
		expect(ticket?.status).not.toBe(TICKET_STATUS.closed);

		expect(await code(acceptCardDesigner(number, admin))).toBe(
			"ALREADY_ACCEPTED"
		);
		expect(
			await TitleGrantModel.countDocuments({
				key: CARD_DESIGNER_TITLE_KEY,
				userId: new mongoose.Types.ObjectId(user.userId),
			})
		).toBe(1);
	});
});
