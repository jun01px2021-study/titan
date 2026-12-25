// The earned chat prefixes (#814) follow the player while they are in game: a
// title given or taken back, a season badge and a guild joined or left each
// tell the game to read the `social` section again.
import { beforeAll, beforeEach, expect, test } from "bun:test";
import { GamePlayerRevModel, mongoose, ProfileModel } from "@hype/db";

import { applyChanges } from "../core/rev-changes";
import { setupGameTests } from "../testing/setup";
import { A, resetPlayersChat } from "./testing";

type Change = Parameters<typeof applyChanges>[0][number];

const userId = new mongoose.Types.ObjectId();

beforeAll(async () => {
	await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	await ProfileModel.create({ name: "Alpha", steamId: A, userId });
});

const change = (
	coll: string,
	fields: Pick<Change, "operationType"> & Partial<Change>
): Change => ({
	_id: { rev: 1 },
	clusterTime: new mongoose.mongo.Timestamp({ i: 1, t: 1_900_000_000 }),
	documentKey: { _id: new mongoose.Types.ObjectId() },
	ns: { coll },
	...fields,
});

const CHANGES: [string, Change][] = [
	[
		"a title is given",
		change("title_grants", {
			fullDocument: { userId },
			operationType: "insert",
		}),
	],
	[
		"a title is taken back",
		change("title_grants", {
			fullDocument: { userId },
			operationType: "update",
			updateDescription: { updatedFields: { removedAt: new Date() } },
		}),
	],
	[
		"a season badge is earned",
		change("season_badges", {
			fullDocument: { userId },
			operationType: "insert",
		}),
	],
	[
		"a guild is joined",
		change("guild_members", {
			fullDocument: { userId },
			operationType: "insert",
		}),
	],
	[
		"a guild is left",
		change("guild_members", {
			fullDocumentBeforeChange: { userId },
			operationType: "delete",
		}),
	],
];

for (const [what, event] of CHANGES) {
	test(`the game reads the prefixes again when ${what}`, async () => {
		expect(await applyChanges([event])).toBe(1);
		const revs = await GamePlayerRevModel.findOne({ steamId: A }).lean();
		expect(Object.keys(revs?.revs ?? {})).toEqual(["social"]);
	});
}
