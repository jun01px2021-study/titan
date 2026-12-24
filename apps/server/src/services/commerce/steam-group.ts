// Whether a player is in the titan.tf Steam group (ISteamUser/GetUserGroupList):
// for the free Titan+ trial and the daily group reward (#154). A failed or
// unreadable answer is "unavailable", never a guess.
//
// This may ask Steam, so call it before a transaction, never inside one.
import type { SteamGroupState } from "@hype/contracts/progression";

import { ENV } from "../../env.server";
import { logEvent } from "../../lib/request-log";
import { cached, clearCache } from "../stats/cache";
import { createSteamWebApi } from "../tf2/steam/web-api";
import { STEAM_GROUP_GID } from "./constants";
import { CommerceError } from "./errors";
import { isPlayerSteamId } from "./steam-bans";

/** How long a member's answer is used again. */
export const MEMBER_CACHE_MS = 60 * 60_000;
/** Any other answer: short, so "Check again" works right after joining. */
export const OTHER_CACHE_MS = 5000;

/** GetUserGroupList for one account, as Steam sent it. */
export type SteamGroupReader = (steamId: string) => Promise<unknown>;

let reader: SteamGroupReader | null = null;

function defaultReader(): SteamGroupReader {
	reader ??= createSteamWebApi({ key: () => ENV.STEAM_API_KEY }).playerGroups;
	return reader;
}

/** TEST ONLY: ask `next` instead of Steam (null builds the real one again). */
export function setSteamGroupReader(next: SteamGroupReader | null): void {
	reader = next;
}

interface GroupListAnswer {
	response?: { groups?: unknown; success?: unknown };
}

/** What Steam's answer says, or null when it cannot be read. */
function readAnswer(body: unknown): SteamGroupState | null {
	const answer = (body as GroupListAnswer | null | undefined)?.response;
	if (answer?.success === false) {
		// Steam hides the groups of a profile that is not public.
		return "private";
	}
	const groups = answer?.groups ?? (answer?.success === true ? [] : null);
	if (!Array.isArray(groups)) {
		return null;
	}
	return groups.some(
		(g: { gid?: unknown } | null) => String(g?.gid) === STEAM_GROUP_GID
	)
		? "member"
		: "not-member";
}

async function askSteam(steamId: string): Promise<SteamGroupState> {
	try {
		const state = readAnswer(await defaultReader()(steamId));
		if (state) {
			return state;
		}
		logEvent("warn", { action: "steam_group.unreadable" });
	} catch (error) {
		logEvent("warn", { action: "steam_group.failed" }, error);
	}
	return "unavailable";
}

/** Whether this account is in the group. Never throws. */
export async function steamGroupState(
	steamId: string | null | undefined
): Promise<SteamGroupState> {
	if (!(steamId && isPlayerSteamId(steamId))) {
		return "unavailable";
	}
	const memberKey = `steam-group:member:${steamId}`;
	const state = await cached(memberKey, MEMBER_CACHE_MS, () =>
		cached(`steam-group:last:${steamId}`, OTHER_CACHE_MS, () =>
			askSteam(steamId)
		)
	);
	if (state !== "member") {
		// Only the short entry keeps this answer.
		clearCache(memberKey);
	}
	return state;
}

/** For the free Titan+ trial: throws when Steam gives no answer. */
export async function isSteamGroupMember(steamId: string): Promise<boolean> {
	const state = await steamGroupState(steamId);
	if (state === "unavailable") {
		throw new CommerceError(
			503,
			"STEAM_UNAVAILABLE",
			"Could not reach Steam, please try again"
		);
	}
	return state === "member";
}
