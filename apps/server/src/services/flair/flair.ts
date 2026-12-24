// Flair: profile cosmetics a player owns and wears on the site. The catalogue
// is code (`@hype/contracts/flair-catalog`); what a player wears is stored on
// the Profile (`flair`), what a player owns is answered by ./ownership.ts.
//
// Equip rules: one item per kind or none; only a known item of that kind; only
// an item the player owns (checked on every equip, never trusted from the
// client). Taking an item off needs no ownership.
//
// A profile theme (#1616) goes on over the single pieces and leaves them
// stored, so taking it off brings the player's own look back. A piece worn
// after it shows on top (`flair.themeOver` names its kind); wearFlair in the
// catalogue is the same rule for the clients.
//
// A Titan+ member's own theme (#1783) goes in the same slot, but not through
// equipFlair: ./own-theme/designs.ts puts it on. Taking it off is the same.
//
// Season items are campaign contract rewards (#1628) and birthday hats
// (./birthday.ts) are given on the birthday: opening your flair or equipping
// never gives either. Titan's own birthday hat (./titan-birthday.ts) is given
// when the player opens their flair in Titan's birthday week. Medals
// (./legacy.ts) come from the Titan 2 roster. Earned items (./earn.ts: battle pass, achievements,
// contracts) are given when the player opens their flair, or equips the item,
// once the goal is met. Shop items are bought (./buy.ts). Both entry points
// take `now` so tests can set the date.
import type { FlairItemDto, FlairMine } from "@hype/contracts/flair";
import {
	FLAIR,
	type FlairItem,
	type FlairKind,
	type FlairLoadout,
	type FlairSeason,
	findFlairItem,
	flairPriceCents,
	isThemeCover,
} from "@hype/contracts/flair-catalog";
import { listFlair } from "@hype/contracts/flair-listing";
import { flairBlurb } from "@hype/contracts/flair-words";
import { OWN_THEME_ID } from "@hype/contracts/theme-look";
import { ProfileModel } from "@hype/db";

import {
	FLAIR_PROFILE_FIELDS,
	grantEarnedFlair,
	grantEarnedItem,
	type ProfileNumbers,
} from "./earn";
import { flairNotFound, flairNotOwned, flairWrongKind } from "./errors";
import { heldLegacyBadges } from "./legacy";
import { ownedFlairIds, ownsFlair } from "./ownership";
import { type FlairRow, wornFlair } from "./ref";
import { takeOffUpdate } from "./take-off";
import { giveTitanHatNow } from "./titan-birthday";

const seasonDto = ({ from, id, label, until }: FlairSeason) => ({
	from,
	id,
	label,
	until,
});

export const toFlairItemDto = (item: FlairItem): FlairItemDto => ({
	animated: item.animated,
	birthday: item.birthday ?? null,
	blurb: flairBlurb(item),
	id: item.id,
	kind: item.kind,
	name: item.name,
	priceCents: flairPriceCents(item),
	quality: item.quality,
	season: item.season ? seasonDto(item.season) : null,
	source: item.source,
});

/** What the player wears now (cleaned; `{}` when nothing). */
export async function equippedFlair(
	steamId: string,
	now: Date = new Date()
): Promise<FlairLoadout> {
	const profile = await ProfileModel.findOne(
		{ steamId },
		{ flair: 1, plusUntil: 1 }
	).lean<FlairRow>();
	return wornFlair(profile, now);
}

/**
 * `GET /api/flair/mine`: the catalogue, owned ids (catalogue order), equipped
 * ids, the credit balance and the player's progress toward earned items.
 * `items` is the catalogue as the player may see it (listFlair). Earned items
 * whose goal is met, and in Titan's birthday week that year's Titan hat, are
 * given first; nothing else is given here.
 */
export async function getMyFlair(
	steamId: string,
	now: Date = new Date()
): Promise<FlairMine> {
	// One read of the profile serves credits, what is worn and the goals.
	const [before, profile] = await Promise.all([
		ownedFlairIds(steamId),
		ProfileModel.findOne(
			{ steamId },
			{ ...FLAIR_PROFILE_FIELDS, credits: 1, flair: 1, plusUntil: 1 }
		).lean<ProfileNumbers & FlairRow & { credits?: number }>(),
	]);
	const [{ given, progress }, titanHat] = await Promise.all([
		grantEarnedFlair(steamId, before.ids, now, profile),
		giveTitanHatNow(steamId, before.ids, now),
	]);
	const owned = new Set([...before.ids, ...given, ...titanHat]);
	return {
		badgeYear: before.badge?.year ?? null,
		credits: profile?.credits ?? 0,
		equipped: wornFlair(profile, now),
		// One listing rule with the web (@hype/contracts/flair-listing): next
		// year's birthday hat stays hidden until it can be given, and a season
		// item the player does not own shows only while its season runs.
		items: listFlair(FLAIR, { now: now.getTime(), owned }).map(toFlairItemDto),
		kept: before.kept,
		owned: FLAIR.filter((i) => owned.has(i.id)).map((i) => i.id),
		progress,
	};
}

/**
 * The write that wears an owned item. A medal also stores the year from the
 * roster next to it (`flair.badgeYear`, none for Titan 1), so every player
 * reference reads it with the profile it already loads.
 */
async function wearUpdate(steamId: string, item: FlairItem) {
	if (item.kind === "theme") {
		return {
			$set: { "flair.theme": item.id },
			$unset: { "flair.own": 1, "flair.themeOver": 1 },
		};
	}
	if (item.kind !== "badge") {
		return { $set: { [`flair.${item.kind}`]: item.id } };
	}
	// A Titan 1 veteran may also wear the Titan 2 Legacy medal, yearless (#1331).
	const held = (await heldLegacyBadges(steamId)).find(
		(badge) => badge.id === item.id
	);
	if (!held) {
		throw flairNotOwned();
	}
	return held.year === null
		? { $set: { "flair.badge": item.id }, $unset: { "flair.badgeYear": 1 } }
		: { $set: { "flair.badge": item.id, "flair.badgeYear": held.year } };
}

/** Matches the player only while a theme shows (./ref.ts, wornFlair). */
const themed = (steamId: string, now: Date) => ({
	$or: [
		{ "flair.theme": { $exists: true, $ne: OWN_THEME_ID } },
		{ "flair.theme": OWN_THEME_ID, plusUntil: { $gt: now } },
	],
	steamId,
});

/** Take one kind off. Under a theme, that brings the theme's own piece back. */
async function takeOff(
	steamId: string,
	kind: FlairKind,
	now: Date
): Promise<void> {
	if (isThemeCover(kind)) {
		const { matchedCount } = await ProfileModel.updateOne(
			themed(steamId, now),
			{ $pull: { "flair.themeOver": kind } }
		);
		if (matchedCount > 0) {
			return;
		}
	}
	await ProfileModel.updateOne({ steamId }, takeOffUpdate([kind]));
}

/** Wear an owned item; a single piece goes on top of a worn theme. */
async function putOn(
	steamId: string,
	item: FlairItem,
	now: Date
): Promise<void> {
	const update = await wearUpdate(steamId, item);
	if (isThemeCover(item.kind)) {
		const { matchedCount } = await ProfileModel.updateOne(
			themed(steamId, now),
			{ ...update, $addToSet: { "flair.themeOver": item.kind } }
		);
		if (matchedCount > 0) {
			return;
		}
	}
	await ProfileModel.updateOne({ steamId }, update);
}

/**
 * Wear `itemId` in `kind`, or with null take that kind off. Unknown item:
 * 404 FLAIR_NOT_FOUND. Item of another kind: 400 FLAIR_WRONG_KIND. Not owned
 * (and, for an earned item, goal not met): 403 FLAIR_NOT_OWNED. Nothing is
 * written on any refusal.
 */
export async function equipFlair(
	steamId: string,
	kind: FlairKind,
	itemId: string | null,
	now: Date = new Date()
): Promise<{ equipped: FlairLoadout }> {
	if (itemId === null) {
		await takeOff(steamId, kind, now);
		return { equipped: await equippedFlair(steamId, now) };
	}
	const item = findFlairItem(itemId);
	if (!item) {
		throw flairNotFound(itemId);
	}
	if (item.kind !== kind) {
		throw flairWrongKind();
	}
	// Not owned yet: an earned item whose goal was met since the last visit is
	// given now; anything else is refused.
	if (
		!(
			(await ownsFlair(steamId, item.id)) ||
			(await grantEarnedItem(steamId, item, now))
		)
	) {
		throw flairNotOwned();
	}
	await putOn(steamId, item, now);
	return { equipped: await equippedFlair(steamId, now) };
}
