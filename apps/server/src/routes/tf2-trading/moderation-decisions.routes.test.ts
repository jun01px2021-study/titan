// The moderators' side of the Outpost over HTTP
// (/api/tf2/trading/moderation), part 2: hiding and restoring a post.
// Access and the report queue: moderation-reports.routes.test.ts.
import { describe, expect, test } from "bun:test";

import type { Classified } from "@hype/contracts/tf2-trading/classified";
import {
	MAX_MODERATION_REASON,
	type VisibilityResult,
	visibilityResultSchema,
} from "@hype/contracts/tf2-trading/moderation";

import {
	call,
	exhaustLimit,
	expectError,
	expectShape,
	fileReport,
	makeUser,
	ok,
	postBuyOrder,
	postListing,
	postPath,
	registerOutpostSuite,
	setHidden,
} from "./testing/kit";
import {
	listingOf,
	reportsBy,
	setVisibility,
	UNKNOWN_ID,
} from "./testing/moderation";

registerOutpostSuite();

describe("PUT /moderation/posts/:id/visibility", () => {
	test("200: hides a listing and resolves its open reports, exact shape", async () => {
		const owner = await makeUser();
		const stranger = await makeUser();
		const reporter = await makeUser();
		const moderator = await makeUser("mod");
		const listing = await postListing(owner);
		await fileReport(reporter, postPath(listing));
		await fileReport(stranger, postPath(listing));

		const res = await setVisibility(moderator, listing.id, {
			hidden: true,
			reason: "  Sold for money elsewhere  ",
		});
		const result = expectShape(
			visibilityResultSchema,
			await ok<VisibilityResult>(res)
		);
		expect(result).toEqual({
			hidden: true,
			hiddenReason: "Sold for money elsewhere",
			id: listing.id,
			resolvedReports: 2,
		});

		// Gone for everyone but its owner and the moderators, who read the reason.
		await expectError(await call("GET", postPath(listing)), 404, "NOT_FOUND");
		await expectError(
			await call("GET", postPath(listing), stranger),
			404,
			"NOT_FOUND"
		);
		const seen = {
			...listing,
			hidden: true,
			hiddenReason: "Sold for money elsewhere",
		};
		expect(await listingOf(listing, owner)).toEqual(seen);
		expect(await listingOf(listing, moderator)).toEqual(seen);
		expect(await reportsBy(moderator, reporter)).toEqual([]);

		// Hidden again with another reason: the reason changes, nothing is left to resolve.
		expect(
			await ok<VisibilityResult>(
				await setVisibility(moderator, listing.id, { hidden: true })
			)
		).toEqual({
			hidden: true,
			hiddenReason: "",
			id: listing.id,
			resolvedReports: 0,
		});
	});

	test("200: restoring clears the reason; keeping a reported post marks its reports kept", async () => {
		const owner = await makeUser();
		const reporter = await makeUser();
		const admin = await makeUser("admin");
		const order = await postBuyOrder(owner);
		await setHidden(admin, "posts", order.id);
		expect(
			await ok<VisibilityResult>(
				await setVisibility(admin, order.id, {
					hidden: false,
					reason: "Checked, fine",
				})
			)
		).toEqual({
			hidden: false,
			hiddenReason: null,
			id: order.id,
			resolvedReports: 0,
		});
		const path = postPath(order, "classifieds");
		expect(await ok<Classified>(await call("GET", path))).toEqual(order);

		const report = await fileReport(reporter, path);
		const kept = await ok<VisibilityResult>(
			await setVisibility(admin, order.id, { hidden: false })
		);
		expect(kept.resolvedReports).toBe(1);
		expect(await reportsBy(admin, reporter, "&state=kept")).toEqual([
			{ ...report, state: "kept" },
		]);
		expect(await ok<Classified>(await call("GET", path))).toEqual(order);
	});
});

describe("PUT /moderation/posts/:id/visibility, refused", () => {
	test("404 for an unknown id", async () => {
		const moderator = await makeUser("mod");
		await expectError(
			await setVisibility(moderator, UNKNOWN_ID),
			404,
			"NOT_FOUND"
		);
	});

	test("400 on a body or an id outside the contract", async () => {
		const owner = await makeUser();
		const moderator = await makeUser("mod");
		const listing = await postListing(owner);
		const bodies: unknown[] = [
			{},
			{ reason: "Spam" },
			{ hidden: "yes" },
			{ hidden: true, reason: "x".repeat(MAX_MODERATION_REASON + 1) },
			{ hidden: true, reason: "<b>x</b>" },
			{ hidden: true, moderatorId: owner.id },
		];
		for (const body of bodies) {
			// biome-ignore lint/performance/noAwaitInLoops: one request after another
			await expectError(
				await setVisibility(moderator, listing.id, body),
				400,
				"VALIDATION_ERROR"
			);
		}
		await expectError(
			await setVisibility(moderator, "nope"),
			400,
			"VALIDATION_ERROR"
		);
		// Nothing was hidden by a refused request.
		expect(await listingOf(listing)).toEqual(listing);
	});

	test("429 past the moderator's limit", async () => {
		const moderator = await makeUser("mod");
		await exhaustLimit("moderation", moderator);
		await expectError(
			await setVisibility(moderator, UNKNOWN_ID),
			429,
			"RATE_LIMITED"
		);
	});
});
