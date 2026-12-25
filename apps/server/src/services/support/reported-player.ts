// Who a report is about (#2066), for the report's page on the staff console.
// Staff can ban from there, so this never guesses: only one Steam ID, one
// profile link or the writer of the reported content is `certain`. A typed
// name counts when it is a player's whole name, and staff still confirm the
// player. A Steam ID nobody on the site has never falls back to the name.
import type { Reported } from "@hype/contracts/admin-report-player";
import type { ReportedContent } from "@hype/contracts/admin-reports";
import { ProfileModel } from "@hype/db";
import { isSteamId64, tryToSteamId64 } from "@hype/db/lib/steamid";

import { reportedPlayerOf } from "../admin/ban-report";
import { resolveProfileLink } from "../admin/user-query";
import { userRowsByIds } from "../admin/users";
import { caseInsensitivePrefix, escapeText } from "../core/text-search";
import type { ObjectIdType } from "./mongo";

/** What a report says about the player. */
export interface ReportNames {
	/** `steamId`: the reported player, when the report has one of its own. */
	about: { id: string; steamId?: string; type: string } | null;
	content: ReportedContent | null;
	message: string;
	reporterId: string;
}

/** Most players offered to staff, and most Steam IDs read from one report. */
const MAX_PLAYERS = 10;
const MAX_IDS = 64;
/** Most /id/ links looked up at Steam for one report. */
const MAX_LINKS = 3;

/*
 * Whole Steam IDs only: a bare short number in a text is not an account id.
 * A /profiles/ link holds a SteamID64.
 */
const STEAM_IDS =
	/\bSTEAM_[0-5]:[01]:\d{1,10}\b|\[U:1:\d{1,10}\]|\b7656\d{13}\b/gi;
const VANITY_LINKS = /steamcommunity\.com\/id\/([\w-]{2,64})/gi;

/** The "who is it" answer of the player report form, without the evidence. */
const PLAYER_PART =
	/\*\*Player Information\*\*([\s\S]*?)(?:\*\*Evidence\*\*|$)/;

const nobody = (typed: string | null): Reported => ({
	match: "none",
	players: [],
	typed,
});

/** The Steam IDs a text gives, and whether a link in it stayed unknown. */
async function steamIdsIn(text: string) {
	const ids = new Set<string>();
	for (const [raw] of text.matchAll(STEAM_IDS)) {
		const id = tryToSteamId64(raw);
		if (id) {
			ids.add(id);
		}
	}
	const names = new Set<string>();
	for (const [, name] of text.matchAll(VANITY_LINKS)) {
		if (name) {
			names.add(name.toLowerCase());
		}
	}
	const links = [...names];
	const found = await Promise.all(
		links
			.slice(0, MAX_LINKS)
			.map((name) =>
				resolveProfileLink(`https://steamcommunity.com/id/${name}`)
			)
	);
	let unknownLink = links.length > MAX_LINKS;
	for (const answer of found) {
		// A link Steam does not know (or a failed lookup) comes back as typed.
		if (answer && isSteamId64(answer)) {
			ids.add(answer);
		} else {
			unknownLink = true;
		}
	}
	return { ids: [...ids], unknownLink };
}

interface ProfileRef {
	steamId: string;
	userId: ObjectIdType;
}

/** The user ids of the accounts with these Steam IDs, by Steam ID. */
async function accountsOf(steamIds: string[]): Promise<Map<string, string>> {
	if (steamIds.length === 0) {
		return new Map();
	}
	const rows = await ProfileModel.find(
		{ steamId: { $in: steamIds.slice(0, MAX_IDS) } },
		{ steamId: 1, userId: 1 }
	).lean<ProfileRef[]>();
	return new Map(rows.map((r) => [r.steamId, String(r.userId)]));
}

/** The whole value, upper and lower case the same, inside an index range. */
const isExactly = (field: "name" | "username", term: string) => ({
	$and: [
		caseInsensitivePrefix(field, term),
		{ [field]: { $options: "i", $regex: `^${escapeText(term)}$` } },
	],
});

/** User ids of the players whose whole name or username is `term`. */
async function usersNamed(term: string): Promise<string[]> {
	if (!term) {
		return [];
	}
	const rows = await ProfileModel.find(
		{ $or: [isExactly("name", term), isExactly("username", term)] },
		{ steamId: 1, userId: 1 }
	)
		.limit(MAX_PLAYERS + 1)
		.lean<ProfileRef[]>();
	return rows.map((r) => String(r.userId));
}

/** `match` with the players' rows; `none` when no account is left. */
async function withPlayers(
	match: Reported["match"],
	userIds: string[],
	typed: string | null
): Promise<Reported> {
	const ids = [...new Set(userIds)].slice(0, MAX_PLAYERS);
	const rows = await userRowsByIds(ids);
	return rows.length > 0
		? { match, players: rows.map(reportedPlayerOf), typed }
		: nobody(typed);
}

/** The writer of the reported content; null for a post of the site itself. */
async function writerOf(
	{ item }: ReportedContent,
	reporterId: string
): Promise<Reported | null> {
	if (!item) {
		return nobody(null);
	}
	if (!item.author) {
		return null;
	}
	// A trade its own sender reported: it is about the other player.
	return item.author.id === reporterId
		? nobody(null)
		: await withPlayers("certain", [item.author.id], null);
}

/** Who the report is about; null when no player can be (the site's posts). */
export async function reportedPlayer({
	about,
	content,
	message,
	reporterId,
}: ReportNames): Promise<Reported | null> {
	if (content) {
		return await writerOf(content, reporterId);
	}
	const named = about?.type === "player" ? about : null;
	const typed = named?.id.trim() || null;
	if (named?.steamId) {
		const accounts = await accountsOf([named.steamId]);
		return accounts.size > 0
			? await withPlayers("certain", [...accounts.values()], typed)
			: nobody(named.steamId);
	}
	const part = PLAYER_PART.exec(message)?.[1] ?? "";
	const read = await steamIdsIn(named ? `${typed ?? ""}\n${part}` : message);
	const accounts = await accountsOf(read.ids);
	// The reporter's own Steam ID is in there often: it names nobody else.
	const ids = read.ids.filter((id) => accounts.get(id) !== reporterId);
	const users = ids.flatMap((id) => accounts.get(id) ?? []);
	const [only] = ids;
	if (named && only && ids.length === 1 && !read.unknownLink) {
		// Without an account, staff see the ID and not a player of that name.
		return users.length === 1
			? await withPlayers("certain", users, typed)
			: nobody(only);
	}
	const byName = (await usersNamed(typed ?? "")).filter(
		(id) => id !== reporterId
	);
	const sure = byName.length === 1 && ids.length === 0 && !read.unknownLink;
	return await withPlayers(
		sure ? "name" : "unsure",
		[...byName, ...users],
		typed
	);
}
