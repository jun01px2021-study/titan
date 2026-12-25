// The news email (#486): only players who turned news mail on, once per
// update, when the update is out and staff ticked email for it.
import { beforeEach, describe, expect, test } from "bun:test";

process.env.JOBS_ENABLED = "false";
process.env.USESEND_URL = "https://send.example.test/";
process.env.USESEND_API_KEY = "us_test_key";
process.env.EMAIL_FROM = "titan <no-reply@example.test>";

const { EmailAddressModel, EmailOutboxModel, ProfileModel, UpdateEntryModel } =
	await import("@hype/db");
const { makeUser, setupTestDb } = await import("../commerce/test-helpers");
const { renderEmail } = await import("../email/templates");
const { emailUpdates } = await import("./email");

setupTestDb("updates-email");

const NOW = new Date("2026-12-26T12:00:00Z");
const HOUR = 3_600_000;
const at = (ms: number) => new Date(NOW.getTime() + ms);

let seq = 0;
async function player(optIn: string[]) {
	seq += 1;
	const address = `news-${seq}@example.test`;
	const userId = await makeUser({}, { contactEmail: address });
	await EmailAddressModel.create({
		address,
		optIn,
		userId,
		verifiedAt: new Date(),
	});
	return String(userId);
}

/** An update; `updatedAt` is its date, so only its own age counts. */
const update = (over: Record<string, unknown> = {}) => {
	seq += 1;
	const date = (over.date as Date | undefined) ?? at(-HOUR);
	return UpdateEntryModel.create(
		[
			{
				createdAt: date,
				date,
				shows: { email: true },
				slug: `update-${seq}`,
				source: { id: `u${seq}`, kind: "titan", url: "/updates" },
				summary: "Double XP on every server until Sunday.",
				title: "Double XP",
				type: "new",
				updatedAt: date,
				...over,
			},
		],
		{ timestamps: false }
	);
};

const mails = () => EmailOutboxModel.find({ kind: "news" }).lean();
const NONE = { queued: 0, skipped: 0, updates: 0 };

beforeEach(async () => {
	await Promise.all([
		EmailAddressModel.deleteMany({}),
		EmailOutboxModel.deleteMany({}),
		ProfileModel.deleteMany({}),
		UpdateEntryModel.deleteMany({}),
	]);
});

describe("news email", () => {
	test("goes once to players who turned news mail on, nobody else", async () => {
		const reader = await player(["news"]);
		await player([]);
		const [row] = await update();
		expect(await emailUpdates({ now: NOW })).toEqual({
			queued: 1,
			skipped: 0,
			updates: 1,
		});
		const [mail, ...rest] = await mails();
		expect(rest).toHaveLength(0);
		expect(mail?.idempotencyKey).toBe(`news:${String(row?._id)}:${reader}`);
		const { subject, text } = renderEmail(
			"news",
			mail?.data as Record<string, unknown>,
			{ locale: "en", name: "Nia", unsubscribeUrl: null }
		);
		expect(subject).toBe("Double XP");
		expect(text).toContain(`/updates/${row?.slug}`);

		// Someone who turns it on later does not get the old one.
		await player(["news"]);
		expect(await emailUpdates({ now: at(HOUR) })).toEqual(NONE);
		expect(await mails()).toHaveLength(1);
	});

	test("not for a draft, a later date, an old update or without the switch", async () => {
		await player(["news"]);
		await update({ hidden: true });
		await update({ date: at(HOUR) });
		await update({ date: at(-48 * HOUR) });
		await update({ shows: { email: false } });
		expect(await emailUpdates({ now: NOW })).toEqual(NONE);
		expect(await mails()).toHaveLength(0);
	});

	test("a run that was stopped goes on where it was", async () => {
		await player(["news"]);
		await player(["news"]);
		const [row] = await update();
		const stop = new AbortController();
		const { enqueueEmail } = await import("../email/outbox");
		await emailUpdates({
			enqueue: (input) => {
				stop.abort();
				return enqueueEmail(input);
			},
			now: NOW,
			signal: stop.signal,
		});
		expect(await mails()).toHaveLength(1);
		const half = await UpdateEntryModel.findById(row?._id).lean();
		expect(half?.emailAt ?? null).toBeNull();

		await emailUpdates({ now: NOW });
		expect(await mails()).toHaveLength(2);
		const done = await UpdateEntryModel.findById(row?._id).lean();
		expect(done?.emailAt).toEqual(NOW);
	});
});
