// The one-time step for events of the old site (#1995): repeated dates get the
// length of the first one, texts lose their slash escapes, the old values are
// kept, and a second run changes nothing.
import { beforeEach, describe, expect, test } from "bun:test";
import { EventModel, mongoose } from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { fixLegacyEventsOnce, LEGACY_EVENTS_MIGRATION_ID } from "./legacy-fix";

setupTestDb("legacy-events-fix");
beforeEach(clearTestDatabase);

const NOW = new Date("2026-12-25T00:00:00Z");
/** Real rows of titan.tf: the first Halloween, and its copy for 2027. */
const FIRST = {
	endAt: new Date("2021-11-06T16:00:00Z"),
	startAt: new Date("2021-09-30T16:00:00Z"),
};
const COPY = {
	endAt: new Date("2027-08-24T16:00:00Z"),
	startAt: new Date("2027-09-30T16:00:00Z"),
};
const RAW = "It\\'s the spooky season.\\r\\n\\r\\nBoo!";
const CLEAN = "It's the spooky season.\n\nBoo!";

const load = (id: mongoose.Types.ObjectId) =>
	EventModel.findById(id).orFail().lean();

describe("events of the old site", () => {
	test("the yearly copies last as long as the first one, and texts read normally", async () => {
		const first = await EventModel.create({
			...FIRST,
			description: RAW,
			legacyId: 1,
			title: "Founder\\'s Halloween",
		});
		const copy = await EventModel.create({
			...COPY,
			// Made again on this site after a schedule change: no `legacyId`.
			description: RAW,
			parentId: first._id,
			title: "Founder\\'s Halloween",
		});

		expect(await fixLegacyEventsOnce(NOW)).toEqual({ changed: 2 });

		const fixed = await load(copy._id);
		expect(fixed.endAt).toEqual(new Date("2027-11-06T16:00:00Z"));
		expect(fixed.startAt).toEqual(COPY.startAt);
		expect(fixed.title).toBe("Founder's Halloween");
		expect(fixed.description).toBe(CLEAN);
		expect((await load(first._id)).endAt).toEqual(FIRST.endAt);

		const backup = await mongoose.connection
			.collection<{ _id: string; before: Record<string, unknown> }>(
				"data_migration_backups"
			)
			.findOne({ _id: `${LEGACY_EVENTS_MIGRATION_ID}:${copy._id}` });
		expect(backup?.before).toEqual({
			description: RAW,
			endAt: COPY.endAt,
			title: "Founder\\'s Halloween",
		});

		expect(await fixLegacyEventsOnce(NOW)).toBeNull();
	});

	test("events of this site and dates without a usable first one stay as they are", async () => {
		const typed = await EventModel.create({
			...FIRST,
			title: "Typed by hand: \\'",
		});
		const alone = await EventModel.create({
			...COPY,
			legacyId: 3,
			parentId: new mongoose.Types.ObjectId(),
			title: "No first one",
		});

		expect(await fixLegacyEventsOnce(NOW)).toEqual({ changed: 0 });
		expect((await load(typed._id)).title).toBe("Typed by hand: \\'");
		expect((await load(alone._id)).endAt).toEqual(COPY.endAt);
	});
});
