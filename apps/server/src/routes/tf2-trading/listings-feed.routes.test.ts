// A new trade listing in the activity feed (#1369): its post, and the switch
// that keeps it out.
import { describe, expect, test } from "bun:test";

import {
	call,
	db,
	expectError,
	makeUser,
	postListing,
	registerOutpostSuite,
	type SessionUser,
} from "./testing/kit";

registerOutpostSuite();

describe("a new listing in the activity feed (#1369)", () => {
	const posts = (owner: SessionUser) =>
		db.PostModel.find({
			authorId: new db.mongoose.Types.ObjectId(owner.id),
			kind: "trade_posted",
		}).lean();

	test("one post that names its items; a bump adds none", async () => {
		const owner = await makeUser();
		const listing = await postListing(owner);
		const [post, ...others] = await posts(owner);
		expect(others).toEqual([]);
		expect(post?.payload).toMatchObject({
			count: 1,
			things: [{ id: listing.id, tf2: true }],
			total: 1,
		});
		await call("POST", `/listings/${listing.id}/bump`, owner);
		expect(await posts(owner)).toHaveLength(1);
	});

	test("its owner can keep it out, only when it is new", async () => {
		const owner = await makeUser();
		const listing = await postListing(owner, { shareToFeed: false });
		expect(await posts(owner)).toEqual([]);
		await expectError(
			await call("PATCH", `/listings/${listing.id}`, owner, {
				body: { shareToFeed: true },
			}),
			400,
			"VALIDATION_ERROR"
		);
	});
});
