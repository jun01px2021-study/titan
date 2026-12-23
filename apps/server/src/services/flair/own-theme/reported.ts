// A member's own theme (#1783) as a report finds it: only while it is worn and
// shows, because that is the only time a visitor sees it.
import { OWN_THEME_ID } from "@hype/contracts/theme-look";
import { ProfileModel, ThemeDesignModel } from "@hype/db";
import type { Types } from "mongoose";

import { wornFlair } from "../ref";
import { picturesOf } from "./parts";

/** The owner's SteamID and the theme's picture, or null. */
export async function reportedTheme(
	id: string
): Promise<{ picture: string | null; steamId: string } | null> {
	const design = await ThemeDesignModel.findById(id, { userId: 1 }).lean<{
		userId: Types.ObjectId;
	}>();
	const profile = design
		? await ProfileModel.findOne(
				{
					"flair.own.id": id,
					"flair.theme": OWN_THEME_ID,
					userId: design.userId,
				},
				{ flair: 1, plusUntil: 1, steamId: 1 }
			).lean<{ flair?: unknown; plusUntil?: Date | null; steamId: string }>()
		: null;
	const { own } = wornFlair(profile);
	return profile && own
		? { picture: picturesOf(own.look)[0] ?? null, steamId: profile.steamId }
		: null;
}
