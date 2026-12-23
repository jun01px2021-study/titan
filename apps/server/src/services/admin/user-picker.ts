// The staff player pickers (team members, grants, gifts, sponsors) with the
// shared player ranking (#1056). Empty box: the staff member's recent
// contacts and the players online now. Typed: the staff search's matches
// (names, every SteamID format, profile links), the exact match first, then
// contacts and online players. Staff still find everyone: a block only takes
// a player out of the suggestions, never out of the search.
import {
	matchTier,
	type PlayerSignal,
	rankMatches,
	rankRows,
	signalOf,
	suggestPlayers,
} from "../social/player-suggestions";
import { searchUsers, type UserRow, userRowsByIds } from "./users";

export type PickerUserRow = UserRow & {
	away?: boolean;
	online: boolean;
	reason: string | null;
};

/** Matches the staff search reads before ranking (more than it returns). */
const SEARCH_POOL = 20;

const withSignal = (
	row: UserRow,
	s: PlayerSignal | undefined
): PickerUserRow => ({
	...row,
	...(s?.away ? { away: true } : {}),
	online: s?.online ?? false,
	reason: s?.reason ?? null,
});

export async function pickerUsers(
	viewerId: string,
	q: string,
	limit: number,
	now = new Date()
): Promise<PickerUserRow[]> {
	const typed = q.trim();
	if (!typed) {
		const ranked = await suggestPlayers(viewerId, limit, now);
		const rows = await userRowsByIds(
			ranked.profiles.map((p) => String(p.userId)),
			now
		);
		return rows.map((r) => withSignal(r, ranked.signals.get(r.id)));
	}
	const { items } = await searchUsers(
		{ limit: Math.max(limit, SEARCH_POOL), page: 1, q: typed },
		now
	);
	const ranked = await rankMatches(
		viewerId,
		typed,
		items.map((r) => r.id),
		items.length,
		now
	);
	const none = signalOf(undefined, false, now);
	return rankRows(
		items,
		(r) => ranked.signals.get(r.id) ?? none,
		(r) =>
			matchTier(
				{
					name: r.name,
					steamId: r.steamId,
					userId: r.id,
					username: r.username,
				},
				typed
			)
	)
		.slice(0, limit)
		.map((r) => withSignal(r, ranked.signals.get(r.id)));
}
