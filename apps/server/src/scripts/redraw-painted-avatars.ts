/**
 * Titan 3D avatars saved before #1833 have a colour painted behind the look.
 * This gives them a see-through picture instead, so the backdrop their player
 * wears shows. The see-through pictures are made by hand: one file per avatar,
 * `<id of the painted upload>.<red|blu>.webp`, in the folder of `--cuts`.
 *   bun apps/server/src/scripts/redraw-painted-avatars.ts                          lists them
 *   bun apps/server/src/scripts/redraw-painted-avatars.ts --cuts <dir>             dry run
 *   bun apps/server/src/scripts/redraw-painted-avatars.ts --cuts <dir> --write     changes them
 * Safe to run twice: an avatar that was redrawn is not in the list again.
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { AVATAR_CLASSES } from "@hype/contracts/avatar-choice";
import { AVATAR_TEAMS } from "@hype/contracts/avatar-look";
import { createDb, mongoose, ProfileModel } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import { chooseAvatar } from "../services/core/avatar-choice";
import { uploadMedia } from "../services/media/uploads";

const { values } = parseArgs({
	options: { cuts: { type: "string" }, write: { type: "boolean" } },
});
const { cuts } = values;
const write = values.write === true;

/** The see-through picture made for a painted upload, and its team. */
function cutFor(upload: string) {
	for (const team of AVATAR_TEAMS) {
		const file = cuts ? join(cuts, `${upload}.${team}.webp`) : "";
		if (file && existsSync(file)) {
			return { file, team };
		}
	}
	return null;
}

console.log(
	`redraw-painted-avatars: target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run)"}`
);
await createDb(ENV, {
	appName: "hype-redraw-painted-avatars",
	autoIndex: false,
});

try {
	const painted = await ProfileModel.find({
		"avatarChoice.kind": "loadout",
		"avatarChoice.team": { $exists: false },
		"avatarChoice.upload": { $exists: true },
	})
		.select({ avatarChoice: 1, userId: 1 })
		.lean();
	for (const { avatarChoice, userId } of painted) {
		const upload = avatarChoice?.upload ?? "";
		const tfClass = AVATAR_CLASSES.find((c) => c === avatarChoice?.tfClass);
		const cut = cutFor(upload);
		if (!(cut && tfClass && userId)) {
			console.log(`  ${upload}: no see-through picture, left as it is`);
			continue;
		}
		if (!write) {
			console.log(`  ${upload}: would use ${cut.file}`);
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: a handful, one at a time.
		const sent = await uploadMedia(String(userId), await readFile(cut.file));
		const { avatar } = await chooseAvatar(String(userId), {
			kind: "loadout",
			team: cut.team,
			tfClass,
			upload: sent.id,
		});
		console.log(`  ${upload}: ${avatar}`);
	}
	console.log(`  ${painted.length} painted avatars`);
} finally {
	await mongoose.disconnect();
}
