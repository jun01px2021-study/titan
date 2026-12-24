// The saved themes of a Titan+ member (#1783, routes/flair/designs.ts).
//
// A design has a saved look and a draft. The draft is kept as the member
// works, so it is there on their next visit and on another device; saving
// turns it into the look. The worn design is a copy of the saved look on the
// Profile (PLACES): `flair.own` for the profile and `flair.siteOwn` for the
// whole website (#1947), each with its id in the slot next to it. Saving a worn
// design changes its copies in the same transaction.
//
// When Titan+ ends nothing here is deleted or changed: ../ref.ts stops
// showing the copy, and shows it again on renewal. Until then the designs can
// be read and deleted, not changed or worn.
import { type FlairLoadout, isKnownPiece } from "@hype/contracts/flair-catalog";
import { OWN_SITE_THEME_ITEM } from "@hype/contracts/site-themes";
import {
	THEME_DESIGN_MAX,
	THEME_DESIGN_PLACES,
	type ThemeDesign,
	type ThemeDesignBody,
	type ThemeDesignPlace,
	type ThemeDesignSaved,
	type ThemeDesigns,
} from "@hype/contracts/theme-designs";
import { cleanLook, OWN_THEME_ID } from "@hype/contracts/theme-look";
import { type mongoose, ProfileModel, ThemeDesignModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { syncAvatarLook } from "../../core/avatar-look";
import { isPlusActive } from "../../core/badges";
import { removeUnusedPictures } from "../../social/draft-pictures";
import { equippedFlair } from "../flair";
import { ownedFlairIds } from "../ownership";
import { takeOffUpdate } from "../take-off";
import {
	designLimit,
	designNotFound,
	designUnsaved,
	plusRequired,
} from "./errors";
import { draftLook, finishedLook } from "./look";
import { keepOwned, picturesOf } from "./parts";

/** The signed-in member. */
export interface DesignOwner {
	plusUntil?: Date | null;
	steamId: string;
	userId: mongoose.Types.ObjectId;
}

interface DesignRow {
	_id: mongoose.Types.ObjectId;
	draft?: unknown;
	look?: unknown;
	name: string;
	pictures?: string[];
	savedAt?: Date | null;
	updatedAt: Date;
}

const lookOf = (raw: unknown) => cleanLook(raw, isKnownPiece);

const toDesign = (row: DesignRow): ThemeDesign => ({
	draft: lookOf(row.draft) ?? null,
	id: String(row._id),
	look: lookOf(row.look) ?? null,
	name: row.name,
	savedAt: row.savedAt?.toISOString() ?? null,
	updatedAt: row.updatedAt.toISOString(),
});

function assertPlus({ plusUntil }: DesignOwner, now: Date): void {
	if (!isPlusActive(plusUntil, now)) {
		throw plusRequired();
	}
}

/** Where the copy of a worn design is, and the slot that says it is on. */
const PLACES = {
	profile: { copy: "own", kind: "theme", worn: OWN_THEME_ID },
	site: { copy: "siteOwn", kind: "siteTheme", worn: OWN_SITE_THEME_ITEM },
} as const satisfies Record<ThemeDesignPlace, object>;

/** Matches the player only while this design is worn in that place. */
const wearing = (
	userId: DesignOwner["userId"],
	id: string,
	place: ThemeDesignPlace
) => {
	const { copy, kind, worn } = PLACES[place];
	return { [`flair.${copy}.id`]: id, [`flair.${kind}`]: worn, userId };
};

/** The member's designs, in the order they were made room for. */
export async function listDesigns(
	{ plusUntil, userId }: DesignOwner,
	now = new Date()
): Promise<ThemeDesigns> {
	const [rows, profile] = await Promise.all([
		ThemeDesignModel.find({ userId }).sort({ slot: 1 }).lean<DesignRow[]>(),
		ProfileModel.findOne({ userId }, { flair: 1 }).lean<{
			flair?: {
				own?: { id?: string };
				siteOwn?: { id?: string };
				siteTheme?: string;
				theme?: string;
			};
		}>(),
	]);
	const wornIn = (place: ThemeDesignPlace) => {
		const { copy, kind, worn } = PLACES[place];
		const flair = profile?.flair;
		return flair?.[kind] === worn ? (flair[copy]?.id ?? null) : null;
	};
	return {
		designs: rows.map(toDesign),
		limit: THEME_DESIGN_MAX,
		plus: isPlusActive(plusUntil, now),
		worn: wornIn("profile"),
		wornSite: wornIn("site"),
	};
}

/** The first free place, or undefined when every one is taken. */
async function freeSlot(userId: DesignOwner["userId"]) {
	const rows = await ThemeDesignModel.find({ userId }, { slot: 1 }).lean<
		{ slot: number }[]
	>();
	const taken = new Set(rows.map(({ slot }) => slot));
	return Array.from({ length: THEME_DESIGN_MAX }, (_, slot) => slot).find(
		(slot) => !taken.has(slot)
	);
}

/** A new design, kept as a draft. A sixth one is refused. */
export async function createDesign(
	owner: DesignOwner,
	{ look, name }: ThemeDesignBody,
	now = new Date()
): Promise<ThemeDesign> {
	assertPlus(owner, now);
	const { userId } = owner;
	const draft = await draftLook(userId, look);
	const row = { draft, name, pictures: picturesOf(draft), updatedAt: now };
	// Two new designs at once can want the same place: the later one looks again.
	for (let attempt = 0; attempt < THEME_DESIGN_MAX; attempt += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: a retry needs the last result
		const slot = await freeSlot(userId);
		if (slot === undefined) {
			break;
		}
		try {
			return toDesign(await ThemeDesignModel.create({ ...row, slot, userId }));
		} catch (error) {
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		}
	}
	throw designLimit();
}

/** Keeps the member's changes without saving the design. */
export async function saveDraft(
	owner: DesignOwner,
	id: string,
	{ look, name }: ThemeDesignBody,
	now = new Date()
): Promise<ThemeDesign> {
	assertPlus(owner, now);
	const { userId } = owner;
	const draft = await draftLook(userId, look);
	const row = await ThemeDesignModel.findOneAndUpdate(
		{ _id: id, userId },
		{
			$addToSet: { pictures: { $each: picturesOf(draft) } },
			$set: { draft, name, updatedAt: now },
		},
		{ returnDocument: "after" }
	).lean<DesignRow>();
	if (!row) {
		throw designNotFound();
	}
	return toDesign(row);
}

/** Back to the saved design. A design that was never saved has none. */
export async function discardDraft(
	{ userId }: DesignOwner,
	id: string,
	now = new Date()
): Promise<ThemeDesign> {
	const row = await ThemeDesignModel.findOne({
		_id: id,
		userId,
	}).lean<DesignRow>();
	if (!row) {
		throw designNotFound();
	}
	const look = lookOf(row.look);
	if (!look) {
		throw designUnsaved();
	}
	const kept = { draft: null, pictures: picturesOf(look), updatedAt: now };
	await ThemeDesignModel.updateOne({ _id: id, userId }, { $set: kept });
	await removeUnusedPictures(userId, row.pictures ?? []);
	return toDesign({ ...row, ...kept });
}

/**
 * Saves the design: hard to read colours are corrected and parts the member
 * does not own are left out; the answer says which. Where it is worn, the
 * change shows at once.
 */
export async function saveDesign(
	owner: DesignOwner,
	id: string,
	{ look: sent, name }: ThemeDesignBody,
	now = new Date()
): Promise<ThemeDesignSaved> {
	assertPlus(owner, now);
	const { steamId, userId } = owner;
	const { dropped, fixes, look } = await finishedLook(owner, sent);
	const saved = {
		draft: null,
		look,
		name,
		pictures: picturesOf(look),
		savedAt: now,
		updatedAt: now,
	};
	const before = await withTransaction(async (session) => {
		const row = await ThemeDesignModel.findOneAndUpdate(
			{ _id: id, userId },
			{ $set: saved },
			{ returnDocument: "before", session }
		).lean<DesignRow>();
		if (!row) {
			throw designNotFound();
		}
		for (const place of THEME_DESIGN_PLACES) {
			// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
			await ProfileModel.updateOne(
				wearing(userId, id, place),
				{ $set: { [`flair.${PLACES[place].copy}.look`]: look } },
				{ session }
			);
		}
		return row;
	});
	await removeUnusedPictures(userId, before.pictures ?? []);
	await syncAvatarLook(steamId, now);
	return { design: toDesign({ ...before, ...saved }), dropped, fixes };
}

/** Wears the saved design in `places`; the other place keeps what it has. */
export async function wearDesign(
	owner: DesignOwner,
	id: string,
	places: readonly ThemeDesignPlace[] = ["profile"],
	now = new Date()
): Promise<{ equipped: FlairLoadout }> {
	assertPlus(owner, now);
	const { steamId, userId } = owner;
	const { ids } = await ownedFlairIds(steamId);
	await withTransaction(async (session) => {
		// A write, so a save or delete at the same moment cannot slip between.
		const row = await ThemeDesignModel.findOneAndUpdate(
			{ _id: id, userId },
			{ $set: { wornAt: now } },
			{ returnDocument: "after", session }
		).lean<DesignRow>();
		if (!row) {
			throw designNotFound();
		}
		const saved = lookOf(row.look);
		if (!saved) {
			throw designUnsaved();
		}
		// A piece sold since the save is left out.
		const { look } = keepOwned(saved, (itemId) => ids.has(itemId));
		await ProfileModel.updateOne(
			{ userId },
			{
				$set: Object.fromEntries(
					places.flatMap((place) => {
						const { copy, kind, worn } = PLACES[place];
						return [
							[`flair.${copy}`, { id, look }],
							[`flair.${kind}`, worn],
						];
					})
				),
				...(places.includes("profile") && {
					$unset: { "flair.themeOver": 1 },
				}),
			},
			{ session }
		);
	});
	await syncAvatarLook(steamId, now);
	return { equipped: await equippedFlair(steamId, now) };
}

/** Deletes the design, takes it off, and removes pictures nothing else uses. */
export async function deleteDesign(
	{ steamId, userId }: DesignOwner,
	id: string
): Promise<void> {
	const row = await withTransaction(async (session) => {
		const deleted = await ThemeDesignModel.findOneAndDelete(
			{ _id: id, userId },
			{ session }
		).lean<DesignRow>();
		if (!deleted) {
			throw designNotFound();
		}
		for (const place of THEME_DESIGN_PLACES) {
			// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
			await ProfileModel.updateOne(
				wearing(userId, id, place),
				takeOffUpdate([PLACES[place].kind]),
				{ session }
			);
		}
		return deleted;
	});
	await removeUnusedPictures(userId, row.pictures ?? []);
	await syncAvatarLook(steamId);
}
