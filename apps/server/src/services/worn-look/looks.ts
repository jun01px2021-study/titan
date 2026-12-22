// "Worn in game" on the profile: reads the looks the game servers reported
// (services/game/players-chat/look.ts writes them) and the player's own switch.
import {
	WORN_CLASSES,
	type WornClass,
	type WornClassLook,
	type WornItem,
	type WornLooks,
} from "@hype/contracts/worn-look";
import { GamePlayerLookModel, ProfileModel } from "@hype/db";
import type { Types } from "mongoose";

import { canViewProfile } from "../social/profiles";
import type { Viewer } from "../social/viewer";

interface StoredItem {
	def: number;
	effect?: number | null;
	model?: string | null;
	paint?: number | null;
	paint2?: number | null;
	quality?: number | null;
	style?: number | null;
}

interface StoredLook {
	at: Date;
	items: StoredItem[];
	team: "blu" | "red";
}

interface StoredLooks {
	hidden?: boolean;
	looks?: Partial<Record<WornClass, StoredLook>>;
}

function itemView(item: StoredItem, team: StoredLook["team"]): WornItem {
	const teamPaint = team === "blu" ? item.paint2 : null;
	return {
		def: item.def,
		effect: item.effect ?? null,
		model: item.model ?? null,
		paint: teamPaint ?? item.paint ?? null,
		quality: item.quality ?? null,
		style: item.style ?? null,
	};
}

function looksOf(doc: StoredLooks): WornClassLook[] {
	return WORN_CLASSES.flatMap((name) => {
		const look = doc.looks?.[name];
		if (!look || look.items.length === 0) {
			return [];
		}
		return [
			{
				class: name,
				items: look.items.map((item) => itemView(item, look.team)),
				seenAt: look.at.toISOString(),
				team: look.team,
			},
		];
	}).sort((a, b) => b.seenAt.localeCompare(a.seenAt));
}

/**
 * The looks of a player as `viewer` may see them. Others get no looks when the
 * player hides the card or their profile is private. A player without an
 * account here has none: podiums and guest lists show such players too.
 */
export async function wornLooks(
	steamId: string,
	viewer: Viewer | null
): Promise<WornLooks> {
	const [profile, doc] = await Promise.all([
		ProfileModel.findOne({ steamId }).lean(),
		GamePlayerLookModel.findOne({ steamId }).lean<StoredLooks>(),
	]);
	if (!profile) {
		return { hidden: false, looks: [] };
	}
	const isOwner = viewer?.id === String(profile.userId);
	const hidden = Boolean(doc?.hidden);
	if (!(doc && (isOwner || (!hidden && canViewProfile(profile, viewer))))) {
		// Whether someone else hides their card is not told either.
		return { hidden: false, looks: [] };
	}
	return { hidden, looks: looksOf(doc) };
}

/** Show or hide the card of one's own profile. */
export async function setWornHidden(
	owner: { steamId: string; userId: Types.ObjectId | string },
	hidden: boolean
): Promise<{ hidden: boolean }> {
	await GamePlayerLookModel.updateOne(
		{ steamId: owner.steamId },
		{ $set: { hidden }, $setOnInsert: { userId: owner.userId } },
		{ upsert: true }
	);
	return { hidden };
}
