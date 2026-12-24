// The heart beside a staff star (#1502): chat, mentions and the forum say so
// for staff who have Titan+ of their own.
//   cd apps/server && bun test src/services/core/plus-marks.test.ts
import { expect, test } from "bun:test";
import { mongoose, UserModel } from "@hype/db";

import { loadAuthors as chatAuthors } from "../chat/authors";
import { shownMentions } from "../chat/mention-people";
import { makeUser, profileOf, setupTestDb } from "../commerce/test-helpers";
import { loadAuthors as forumAuthors } from "../forum/authors";

setupTestDb("plus_marks");

/** What each surface sends for a player: the badge and the Titan+ beside it. */
async function marksOf(role: string, fields: Record<string, unknown>) {
	const userId = await makeUser({}, fields);
	const steamId = (await profileOf(userId))?.steamId ?? "";
	await UserModel.collection.insertOne({
		_id: userId,
		email: `${steamId}@example.test`,
		name: "Demo",
		role,
	});
	const row = {
		_id: new mongoose.Types.ObjectId(),
		mentions: [{ length: 5, start: 0, steamId }],
		message: "@demo",
	};
	const seen = [
		(await chatAuthors([steamId])).get(steamId),
		(await shownMentions([row])).get(String(row._id))?.[0],
		(await forumAuthors([userId])).get(String(userId)),
	];
	return seen.map((one) => [one?.badge ?? null, one?.plus ?? false]);
}

const plusUntil = new Date(Date.now() + 86_400_000);
const everywhere = (badge: "admin" | "mod" | "plus", plus: boolean) =>
	Array.from({ length: 3 }, () => [badge, plus]);

test("staff with Titan+ have both, staff without it only their role", async () => {
	expect(await marksOf("admin", { plusUntil })).toEqual(
		everywhere("admin", true)
	);
	expect(await marksOf("mod", {})).toEqual(everywhere("mod", false));
	expect(await marksOf("mod", { plusUntil: new Date(0) })).toEqual(
		everywhere("mod", false)
	);
});

test("a player's Titan+ is the badge, and undercover staff look the same", async () => {
	expect(await marksOf("user", { plusUntil })).toEqual(
		everywhere("plus", false)
	);
	expect(
		await marksOf("admin", { plusUntil, settings: { undercover: true } })
	).toEqual(everywhere("plus", false));
});
