// Maniac titles (#779): a title for each of the most active players of the
// last days, per game mode, per class and overall. A daily job
// (jobs/pkg-core.ts, 00:20 UTC) works them out from the day buckets of active
// time (GamePlaytimeDay, written by game/players-chat/active-time.ts) and
// hands them out as title items through grants.ts, so a player can wear one
// on the site and in game. Discord roles follow the titles
// (discord-bot/maniac-roles.ts); the week's new Maniacs are posted by
// maniac-weekly.ts, and maniac-link.ts tells who has to link Discord first.
//
// Off until an admin switches it on; while off nothing is given or taken.
// The rules are in maniac-ranking.ts, the numbers in maniac-settings.ts.
// Players without a profile and banned players are not ranked. A title staff
// gave by hand is never taken back here.
import type { ManiacAdmin, ManiacSettings } from "@hype/contracts/maniac";
import {
	MANIAC_COLOR,
	MANIAC_TITLES,
	type ManiacTitle,
	maniacTitleOfKey,
} from "@hype/contracts/maniac-titles";
import {
	GamePlaytimeDayModel,
	type mongoose,
	ProfileModel,
	TitleGrantModel,
} from "@hype/db";

import { logEvent } from "../../lib/request-log";
import { bannedAmong } from "../core/bans";
import { checkRolesOfUserNow } from "../discord-bot/role-nudge";
import { ensureGrant, ensureTitleDefinition, revokeGrant } from "./grants";
import { tellToLinkDiscord } from "./maniac-link";
import {
	type ManiacStandings,
	maniacStandings,
	type PlayRow,
	recordedDaysOf,
} from "./maniac-ranking";
import { maniacSettings } from "./maniac-settings";
import { addDays, utcDayKey } from "./periods";

type ObjectId = mongoose.Types.ObjectId;

/** `TitleGrant.source` of the titles given here. */
export const MANIAC_SOURCE = "titles-maniac";

/** SteamID64 → user id of the players a title may go to. */
async function eligiblePlayers(
	steamIds: readonly string[],
	now: Date
): Promise<Map<string, string>> {
	const profiles = await ProfileModel.find(
		{ steamId: { $in: [...steamIds] } },
		{ steamId: 1, userId: 1 }
	).lean<{ steamId: string; userId: ObjectId }[]>();
	const banned = await bannedAmong(profiles, now);
	return new Map(
		profiles
			.filter((_, i) => !banned[i])
			.map((p) => [p.steamId, String(p.userId)])
	);
}

interface Standings extends ManiacStandings {
	/** SteamID64 → user id. */
	users: Map<string, string>;
}

/** Today is left out: it is not over, so every window ends yesterday. */
async function readStandings(
	settings: ManiacSettings,
	now: Date
): Promise<Standings> {
	const lastDay = addDays(utcDayKey(now), -1);
	const firstDay = addDays(
		lastDay,
		1 - settings.windowDays - settings.graceDays
	);
	const rows = await GamePlaytimeDayModel.find(
		{ day: { $gte: firstDay, $lte: lastDay } },
		{ classes: 1, day: 1, modes: 1, steamId: 1 }
	).lean<PlayRow[]>();
	const users = await eligiblePlayers(
		[...new Set(rows.map((row) => row.steamId))],
		now
	);
	const standings = maniacStandings(
		rows.filter((row) => users.has(row.steamId)),
		// Every player's days: a ban must not lower the minimum.
		recordedDaysOf(rows),
		lastDay,
		settings
	);
	return { ...standings, users };
}

interface HeldGrant {
	key: string;
	source: string;
	userId: ObjectId;
}

const openGrants = () =>
	TitleGrantModel.find(
		{
			key: { $in: MANIAC_TITLES.map((title) => title.key) },
			removedAt: { $type: "null" },
		},
		{ key: 1, source: 1, userId: 1 }
	).lean<HeldGrant[]>();

interface Change {
	op: "grant" | "revoke";
	title: ManiacTitle;
	userId: string;
}

/** Revokes first, then the new titles. */
function maniacChanges(
	{ keep, users, winners }: Standings,
	held: readonly HeldGrant[]
): Change[] {
	const usersOf = (ids: Set<string> | undefined) =>
		new Set([...(ids ?? [])].flatMap((steamId) => users.get(steamId) ?? []));
	const holding = new Set(held.map((g) => `${g.key}:${String(g.userId)}`));
	const keepers = new Map(
		MANIAC_TITLES.map((title) => [title.id, usersOf(keep.get(title.id))])
	);
	const revokes = held.flatMap((grant): Change[] => {
		const title = maniacTitleOfKey(grant.key);
		const userId = String(grant.userId);
		return grant.source === MANIAC_SOURCE &&
			title &&
			!keepers.get(title.id)?.has(userId)
			? [{ op: "revoke", title, userId }]
			: [];
	});
	const grants = MANIAC_TITLES.flatMap((title) =>
		[...usersOf(winners.get(title.id))]
			.filter((userId) => !holding.has(`${title.key}:${userId}`))
			.map((userId): Change => ({ op: "grant", title, userId }))
	);
	return [...revokes, ...grants];
}

/** True when the title changed hands. */
async function applyChange({ op, title, userId }: Change): Promise<boolean> {
	if (op === "revoke") {
		return await revokeGrant({ key: title.key, userId });
	}
	// Made on first use: only modes somebody plays get an item.
	await ensureTitleDefinition({
		color: MANIAC_COLOR,
		key: title.key,
		text: title.name,
	});
	const grant = await ensureGrant({
		key: title.key,
		source: MANIAC_SOURCE,
		userId,
	});
	return grant.status === "granted";
}

export interface ManiacSyncResult {
	enabled: boolean;
	/** Grant or revoke that threw (logged; the next run tries again). */
	failed: number;
	granted: number;
	revoked: number;
}

/**
 * Give and take the Maniac titles for the window that ended yesterday. One
 * change at a time, each in its own transaction; a failure is logged and the
 * rest carry on. Idempotent.
 */
export async function runManiacTitles({
	now = new Date(),
	signal,
}: {
	now?: Date;
	signal?: AbortSignal;
} = {}): Promise<ManiacSyncResult> {
	const { settings } = await maniacSettings();
	const result: ManiacSyncResult = {
		enabled: settings.enabled,
		failed: 0,
		granted: 0,
		revoked: 0,
	};
	if (!settings.enabled) {
		return result;
	}
	const [standings, held] = await Promise.all([
		readStandings(settings, now),
		openGrants(),
	]);
	for (const change of maniacChanges(standings, held)) {
		if (signal?.aborted) {
			break;
		}
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction at a time, revokes before grants
			if (await applyChange(change)) {
				result[change.op === "grant" ? "granted" : "revoked"] += 1;
				await checkRolesOfUserNow(change.userId);
				if (change.op === "grant") {
					await tellToLinkDiscord(change.userId, change.title, MANIAC_SOURCE);
				}
			}
		} catch (error) {
			result.failed += 1;
			logEvent(
				"warn",
				{
					action: "titles.maniac_sync_failed",
					key: change.title.key,
					op: change.op,
					userId: change.userId,
				},
				error
			);
		}
	}
	return result;
}

/** The staff view: the numbers, and what they would give today. */
export async function maniacAdminView(now = new Date()): Promise<ManiacAdmin> {
	const { settings, updatedAt } = await maniacSettings();
	const [{ window, winners }, held] = await Promise.all([
		readStandings(settings, now),
		openGrants(),
	]);
	const holders = Map.groupBy(held, (grant) => grant.key);
	const titles = MANIAC_TITLES.map((title) => {
		const qualified = window.qualified.get(title.id) ?? [];
		const last = qualified.at(-1);
		return {
			given: winners.has(title.id),
			holders: holders.get(title.key)?.length ?? 0,
			id: title.id,
			kind: title.kind,
			lowestMinutes: last ? Math.floor(last.seconds / 60) : null,
			name: title.name,
			qualified: qualified.length,
		};
	}).filter((title) => title.qualified > 0 || title.holders > 0);
	return {
		minimumMinutes: window.minimumSeconds / 60,
		recordedDays: window.recordedDays,
		settings,
		titles,
		updatedAt: updatedAt?.toISOString() ?? null,
	};
}
