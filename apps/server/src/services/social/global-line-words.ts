// The one short sentence of each all-server chat line (#163, #1714), in
// parts: plain words, players and items. ./global-line-text.ts gives the
// players their chat name and the items their rarity colour.
//
// Items read as in TF2 and as the game servers print a drop of their own
// (titan-supply/util.sp): "<player> has found: <item>".
//
// Kinds without words of their own here say the headline of their activity
// post (./system-post-describe.ts).
import { plainText } from "@hype/contracts/colour-codes";
import { normalizeQuality, qualityHex } from "@hype/contracts/items";
import type { PostKind } from "@hype/db";

import { countOf, type FoundItem } from "./item-refs";
import { count, fmt, money } from "./post-words";
import { describeSystemPost, ordinal } from "./system-post-describe";
import type { SystemPayloads } from "./system-posts";

/** A player the line names. */
export interface LinePlayer {
	name: string;
	/** Empty when it is not known: the name is then plain. */
	steamId: string;
}

export type LinePart =
	| string
	| { player: LinePlayer }
	/** An item, with the colour of its rarity as RRGGBB. */
	| { hex: string; text: string };

/** The sentence with at most `shown` item names; the rest is "3 more". */
export type LineWords = (shown: number) => LinePart[];

/** Item names a line spells out when there is room. */
export const ITEMS_SHOWN = 4;

const LEADING_THE = /^the /i;
/** Stands for the player in a post's headline. */
const PLAYER_MARK = "\u{E000}";

/** "a", "a and b", "a, b and c", of parts. */
const listParts = (items: readonly LinePart[][]): LinePart[] =>
	items.flatMap((item, index) => {
		if (index === 0) {
			return item;
		}
		return [index === items.length - 1 ? " and " : ", ", ...item];
	});

interface Row {
	hex: string;
	name: string;
	times: number;
}

/** The items by name and rarity, in the order the post has them. */
function rowsOf(items: readonly Partial<FoundItem>[]): Row[] {
	const rows = new Map<string, Row>();
	for (const item of items) {
		const name = plainText(item.name);
		if (!name) {
			continue;
		}
		const hex = qualityHex(normalizeQuality(item.quality) ?? "Common");
		const key = `${hex} ${name}`;
		const times = (rows.get(key)?.times ?? 0) + countOf(item);
		rows.set(key, { hex, name, times });
	}
	return [...rows.values()];
}

interface Finds {
	items?: readonly Partial<FoundItem>[];
	total?: number;
}

/** "Team Captain, 2x Supply Drop Fragment and 3 more". */
function findParts(
	{ items = [], total = 0 }: Finds,
	shown: number,
	noun: string
): LinePart[] {
	const rows = rowsOf(items);
	const all = Math.max(
		total,
		rows.reduce((sum, { times }) => sum + times, 0)
	);
	const named = rows.slice(0, shown);
	if (named.length === 0) {
		return [count(Math.max(1, all), noun)];
	}
	const more = all - named.reduce((sum, { times }) => sum + times, 0);
	return listParts([
		...named.map(({ hex, name, times }): LinePart[] => [
			...(times > 1 ? [`${fmt(times)}x `] : []),
			{ hex, text: name },
		]),
		...(more > 0 ? [[`${fmt(more)} more`]] : []),
	]);
}

const foundOrUnboxed = (how: string | undefined) =>
	how === "unbox" ? " has unboxed: " : " has found: ";

/** An Unusual says so in its name: "Unusual Team Captain". */
function unusualParts(finds: Finds, shown: number): LinePart[] {
	const items = (finds.items ?? []).flatMap((item) => {
		const name = plainText(item.name).replace(LEADING_THE, "");
		return name ? [{ ...item, name: `Unusual ${name}` }] : [];
	});
	return findParts({ ...finds, items }, shown, "Unusual item");
}

type Payload<K extends keyof SystemPayloads> = Partial<SystemPayloads[K]>;
type Words<K extends keyof SystemPayloads> = (
	payload: Payload<K>,
	actor: LinePlayer,
	shown: number
) => LinePart[] | null;

const playerPart = (
	name: string | undefined,
	steamId: string | null | undefined
): LinePart => ({ player: { name: name ?? "", steamId: steamId ?? "" } });

/** ": #1 Ana, #2 Bo and #3 Cy", or nothing. */
const topParts = (
	top: readonly { name: string; rank: number; steamId: string }[]
) =>
	top.length > 0
		? [
				": ",
				...listParts(
					top
						.slice(0, 3)
						.map((one) => [`#${one.rank} `, playerPart(one.name, one.steamId)])
				),
			]
		: [];

/** Null: the headline of the post says it. */
const WORDS: { readonly [K in keyof SystemPayloads]?: Words<K> } = {
	guild_founded: ({ name, tag }, player) => [
		{ player },
		` founded the guild ${[tag ? `[${tag}]` : "", name].filter(Boolean).join(" ")}`,
	],
	legend_defeated: ({ legend, winnerName, winnerSteamId }) =>
		winnerName
			? [
					playerPart(winnerName, winnerSteamId),
					` defeated ${legend || "a Legend"}`,
				]
			: null,
	marriage: (wedding) => [
		playerPart(wedding.proposerName, wedding.proposerSteamId),
		" and ",
		playerPart(wedding.accepterName, wedding.accepterSteamId),
		" got married",
	],
	plus_donation: ({ months = 0 }, player) => [
		{ player },
		` is supporting Titan with ${months > 0 ? `${count(months, "month")} of ` : ""}Titan+`,
	],
	rare_drop: (finds, player, shown) => [
		{ player },
		foundOrUnboxed(finds.how),
		...findParts(finds, shown, "rare item"),
	],
	rebirth: ({ to = 0 }, player) =>
		to > 0 ? [{ player }, ` reached Rebirth ${fmt(to)}`] : null,
	safe_unlocked: ({
		bonusCents = 0,
		safeNumber = 0,
		winnerName,
		winnerSteamId,
	}) =>
		winnerName
			? [
					playerPart(winnerName, winnerSteamId),
					` unlocked ${safeNumber > 0 ? `the ${ordinal(safeNumber)} safe` : "a safe"}`,
					...(bonusCents > 0 ? [` and its ${money(bonusCents)} bonus`] : []),
				]
			: null,
	season_top: ({ name, season = 0, top = [] }) => [
		`${name || (season > 0 ? `Season ${season}` : "The season")} has ended`,
		...topParts(top),
	],
	tournament_top: ({ name, top = [] }) => [
		`${name || "The tournament"} has ended`,
		...topParts(top),
	],
	unusual_drop: (finds, player, shown) => [
		{ player },
		foundOrUnboxed(finds.how),
		...unusualParts(finds, shown),
	],
	weapon_kept: (finds, player, shown) => [
		{ player },
		" has kept: ",
		...findParts(finds, shown, "rare weapon"),
	],
};

/** The headline of the post, with the player in it. */
function headline(
	kind: string,
	payload: unknown,
	player: LinePlayer
): LinePart[] | null {
	const post = describeSystemPost(kind as PostKind, payload, {
		actorName: PLAYER_MARK,
		postId: "",
	});
	return (
		post?.title
			.split(PLAYER_MARK)
			.flatMap((text, index) => (index > 0 ? [{ player }, text] : [text]))
			.filter(Boolean) ?? null
	);
}

/** The words of a line about `actor`; null for a kind without any. */
export function lineWords(
	{ kind, payload }: { kind: string; payload: unknown },
	actor: LinePlayer
): LineWords | null {
	const own = WORDS[kind as keyof SystemPayloads] as
		| ((
				payload: unknown,
				actor: LinePlayer,
				shown: number
		  ) => LinePart[] | null)
		| undefined;
	const say = (shown: number) =>
		own?.(payload ?? {}, actor, shown) ?? headline(kind, payload, actor);
	return say(ITEMS_SHOWN) ? (shown) => say(shown) ?? [] : null;
}
