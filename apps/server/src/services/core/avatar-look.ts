// The picture of a Titan 3D avatar with its backdrop behind it (#1833).
//
// The player's browser uploads their in-game look with nothing behind it (the
// cut). This file draws it on the backdrop item they wear, or on the team wall
// without one, and that drawn picture is `Profile.avatar`. Nobody has to save
// their avatar again: when the worn backdrop changes, the avatar follows, in
// every place that shows a plain picture too (share cards, Discord, the game).
// The site itself shows the cut on the live backdrop
// (@hype/contracts/avatar-look).
//
// The backdrops are still pictures of the site's own CSS art
// (apps/web/public/avatars/backdrop, drawn by
// apps/web/scripts/backdrop-art, copied next to the server by the Dockerfile).
// A drawn picture is kept while the avatar is, so putting a backdrop back on
// draws nothing.
//
// The film of an avatar that moves gets a small copy here (#1996): lists play
// that one, and fifty full sheets would fill a phone's memory.
import { AVATAR_PICTURE_SIZE } from "@hype/contracts/avatar-choice";
import {
	type AvatarTeam,
	type LookFilm,
	lookKey,
	SHEET_COLUMNS,
	SMALL_SHEET_CELL,
	smallSheetKey,
} from "@hype/contracts/avatar-look";
import { flairSlug, wornId } from "@hype/contracts/flair-worn";
import { ProfileModel, UserModel } from "@hype/db";
import { Image } from "bun";

import { logEvent } from "../../lib/request-log";
import { readPublicFile, resvgReady, toPng } from "../email/hat-avatar-render";
import { type FlairRow, wornFlair } from "../flair/ref";
import {
	type MediaBucket,
	mediaBucket,
	UPLOADS_PREFIX,
} from "../media/storage";

const SIZE = AVATAR_PICTURE_SIZE;
const QUALITY = 88;
const SMALL_QUALITY = 80;

/** The team walls of the site (apps/web/src/backdrops-look.css), as sRGB. */
const WALLS: Record<AvatarTeam, { edge: string; mid: string; spot: string }> = {
	blu: { edge: "#0e2433", mid: "#2b5b78", spot: "#5f9abc" },
	red: { edge: "#37120e", mid: "#7e3029", spot: "#c86556" },
};

/** The stored parts of a Titan 3D avatar. */
interface Look {
	/** Keys of the pictures drawn from this cut so far, the small sheet too. */
	drawn?: string[] | null;
	/** The film of an act that moves (#1969); its sheet is an upload too. */
	motion?: LookFilm | null;
	team: AvatarTeam;
	/** Id of the cut (`MediaUpload.id`). */
	upload: string;
}

interface LookRow extends FlairRow {
	_id: unknown;
	avatar?: string | null;
	avatarChoice?: {
		drawn?: string[];
		motion?: LookFilm | null;
		team?: string;
		upload?: string;
	};
	steamId: string;
	userId?: unknown;
}

const LOOK_FIELDS = {
	avatar: 1,
	avatarChoice: 1,
	flair: 1,
	plusUntil: 1,
	steamId: 1,
	userId: 1,
} as const;

/** Profiles that show a Titan 3D avatar. */
const WITH_LOOK = {
	"avatarChoice.kind": "loadout",
	"avatarChoice.team": { $exists: true },
	"avatarChoice.upload": { $exists: true },
} as const;

/** Where the backdrop's still picture is, inside apps/web/public. */
export const backdropStill = (backdrop: string): string =>
	`avatars/backdrop/${flairSlug(backdrop)}.webp`;

/** resvg reads PNG, the site keeps WebP. */
const layer = async (bytes: Uint8Array): Promise<string> => {
	const png = await new Image(bytes).resize(SIZE, SIZE).png().bytes();
	return `<image width="${SIZE}" height="${SIZE}" xlink:href="data:image/png;base64,${Buffer.from(png).toString("base64")}"/>`;
};

/** `radial-gradient(circle at 50% 38%, …)`: it reaches the farthest corner. */
function wall(team: AvatarTeam): string {
	const { edge, mid, spot } = WALLS[team];
	const cx = SIZE / 2;
	const cy = SIZE * 0.38;
	const reach = Math.hypot(cx, SIZE - cy);
	return `<defs><radialGradient id="wall" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${reach}"><stop offset="0" stop-color="${spot}"/><stop offset="0.46" stop-color="${mid}"/><stop offset="1" stop-color="${edge}"/></radialGradient></defs><rect width="${SIZE}" height="${SIZE}" fill="url(#wall)"/>`;
}

/** The cut on the team wall and the backdrop, as a WebP square. */
export async function drawLook(
	cut: Uint8Array,
	team: AvatarTeam,
	backdrop?: string
): Promise<Uint8Array> {
	const [still, figure] = await Promise.all([
		backdrop ? readPublicFile(backdropStill(backdrop)).then(layer) : "",
		layer(cut),
		resvgReady(),
	]);
	const png = toPng(
		`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${wall(team)}${still}${figure}</svg>`
	);
	return await new Image(png).webp({ quality: QUALITY }).bytes();
}

const logFailed = (error: unknown) =>
	logEvent("warn", { action: "avatar.look.draw" }, error);

const uploadOf = async ({ storage }: MediaBucket, id: string) => {
	const bytes = await storage.get(`${UPLOADS_PREFIX}${id}.webp`);
	if (!bytes) {
		throw new Error(`The picture ${id} of a look is not in storage`);
	}
	return bytes;
};

/**
 * The key of the small sheet of a look that moves, made if it was not yet.
 * Null when there is none; one that could not be made keeps nobody from their
 * avatar, and the job tries again.
 */
async function smallSheet(
	bucket: MediaBucket,
	{ drawn, motion, upload }: Look
): Promise<string | null> {
	if (!motion) {
		return null;
	}
	const key = smallSheetKey(upload, motion.upload);
	if (drawn?.includes(key)) {
		return key;
	}
	try {
		const small = await new Image(await uploadOf(bucket, motion.upload))
			.resize(
				SMALL_SHEET_CELL * SHEET_COLUMNS,
				(SMALL_SHEET_CELL * motion.frames) / SHEET_COLUMNS
			)
			.webp({ quality: SMALL_QUALITY })
			.bytes();
		await bucket.storage.put(key, small, { contentType: "image/webp" });
		return key;
	} catch (error) {
		logFailed(error);
		return null;
	}
}

/** The key of the look on what the player wears now, drawn if it was not yet. */
async function wornLook(
	bucket: MediaBucket,
	{ drawn, motion, team, upload }: Look,
	profile: FlairRow,
	now: Date
): Promise<string> {
	const backdrop = wornId(wornFlair(profile, now), "backdrop");
	const key = lookKey(upload, team, backdrop, motion ?? undefined);
	if (drawn?.includes(key)) {
		return key;
	}
	const cut = await uploadOf(bucket, upload);
	await bucket.storage.put(key, await drawLook(cut, team, backdrop), {
		contentType: "image/webp",
	});
	return key;
}

/**
 * The pictures of the look on what the player wears now, drawn if they were
 * not yet: `key` is the avatar, `drawn` all to remember and to take away later.
 */
export async function drawnLook(
	bucket: MediaBucket,
	look: Look,
	profile: FlairRow,
	now = new Date()
): Promise<{ drawn: string[]; key: string }> {
	const key = await wornLook(bucket, look, profile, now);
	const small = await smallSheet(bucket, look);
	return { drawn: small ? [key, small] : [key], key };
}

/** Takes drawn pictures out of storage; one that stays behind is harmless. */
export async function dropDrawn(keys: readonly string[] | null | undefined) {
	const bucket = mediaBucket();
	if (!(bucket && keys?.length)) {
		return;
	}
	const answers = await Promise.allSettled(
		keys.map((key) => bucket.storage.delete(key))
	);
	const failed = answers.filter(({ status }) => status === "rejected").length;
	if (failed > 0) {
		logEvent("warn", { action: "avatar.look.drop", failed });
	}
}

/** Shows the look on the backdrop worn now; true when the avatar changed. */
async function followBackdrop(row: LookRow, now: Date): Promise<boolean> {
	const bucket = mediaBucket();
	const { drawn, motion, team, upload } = row.avatarChoice ?? {};
	if (!(bucket && upload && (team === "red" || team === "blu"))) {
		return false;
	}
	const look: Look = { drawn, motion, team, upload };
	const pictures = await drawnLook(bucket, look, row, now);
	const avatar = bucket.publicUrl(pictures.key);
	const changed = avatar !== row.avatar;
	const fresh = pictures.drawn.filter((key) => !drawn?.includes(key));
	if (!changed && fresh.length === 0) {
		return false;
	}
	// Only while this look is still the one worn: the player may have saved
	// another avatar meanwhile.
	const { matchedCount } = await ProfileModel.updateOne(
		{
			"avatarChoice.kind": "loadout",
			"avatarChoice.upload": upload,
			_id: row._id,
		},
		{
			$addToSet: { "avatarChoice.drawn": { $each: pictures.drawn } },
			$set: { avatar },
		}
	);
	if (matchedCount === 0) {
		await dropDrawn(fresh);
		return false;
	}
	if (changed && row.userId) {
		await UserModel.updateOne({ _id: row.userId }, { $set: { image: avatar } });
	}
	return changed;
}

/**
 * The player may wear another backdrop now: their Titan 3D avatar follows.
 * Never fails the change that called it; the job (jobs/pkg-core.ts) tries
 * again.
 */
export async function syncAvatarLook(
	steamId: string,
	now = new Date()
): Promise<void> {
	try {
		const row = await ProfileModel.findOne({ steamId, ...WITH_LOOK })
			.select(LOOK_FIELDS)
			.lean<LookRow>();
		if (row) {
			await followBackdrop(row, now);
		}
	} catch (error) {
		logFailed(error);
	}
}

/**
 * Every Titan 3D avatar on the backdrop its player wears now: for a backdrop
 * that went without the player changing anything (Titan+ ended, the item was
 * sold) and for a picture that could not be drawn. Answers how many changed.
 */
export async function syncAllAvatarLooks(
	now: Date,
	signal?: AbortSignal
): Promise<{ changed: number; failed: number; looks: number }> {
	const result = { changed: 0, failed: 0, looks: 0 };
	const rows = ProfileModel.find(WITH_LOOK)
		.select(LOOK_FIELDS)
		.lean<LookRow>()
		.cursor();
	for await (const row of rows) {
		if (signal?.aborted) {
			break;
		}
		result.looks += 1;
		try {
			if (await followBackdrop(row, now)) {
				result.changed += 1;
			}
		} catch (error) {
			result.failed += 1;
			logFailed(error);
		}
	}
	return result;
}
