// The big moments the activity feed posts about a player (issue #755): one
// function per event, called by that event's own service inside its
// transaction. What each writes, and how the next one of the same kind joins
// the post, is here; who allows it and the merging are in ./moment-posts.ts.
import { FLAIR } from "@hype/contracts/flair-catalog";
import { titleDef } from "@hype/contracts/titles-catalog";
import type { mongoose } from "@hype/db";

import { type Pot, potItems } from "./held-items";
import { joinItems } from "./item-refs";
import { type MomentOptions, shareMoment } from "./moment-posts";
import type { SystemPayloads } from "./system-posts";

type Id = string | mongoose.Types.ObjectId;

/** Player `userId` confirmed one or more rebirths at once. */
export const shareRebirth = (
	userId: Id,
	rebirth: SystemPayloads["rebirth"],
	opts: MomentOptions
) =>
	shareMoment(
		"rebirth",
		userId,
		rebirth,
		(previous) => ({
			...rebirth,
			chests: (previous.chests ?? 0) + rebirth.chests,
			from: Math.min(previous.from ?? rebirth.from, rebirth.from),
		}),
		opts
	);

/* ---------------------------------- level --------------------------------- */

const FIRST_LEVEL = 10;
const LEVEL_STEP = 25;

/** The highest milestone in (from, to]: level 10, then every 25. Null for none. */
export function levelMilestone(from: number, to: number): number | null {
	const step = Math.floor(to / LEVEL_STEP) * LEVEL_STEP;
	const milestone = step > 0 ? step : FIRST_LEVEL;
	return from < milestone && milestone <= to ? milestone : null;
}

/** The level people see went up from `from` to `to`. */
export async function shareLevelUp(
	userId: Id,
	{ from, rebirths, to }: { from: number; rebirths: number; to: number },
	opts: MomentOptions
): Promise<void> {
	const level = levelMilestone(from, to);
	if (level !== null) {
		const payload = { level, rebirths };
		await shareMoment("level_up", userId, payload, () => payload, opts);
	}
}

export const shareBattlepassDone = (
	userId: Id,
	pass: SystemPayloads["battlepass_done"],
	opts: MomentOptions
) => shareMoment("battlepass_done", userId, pass, () => pass, opts);

/* ------------------------------- achievements ----------------------------- */

/** Lifetime counters with a goal. Levels have their own post. */
const GOAL_STATS = new Set<string>(["kills", "assists", "deaths", "roundsWon"]);

/** Every counter goal with the flair it unlocks, lowest goal first. */
export const COUNTER_GOALS = FLAIR.flatMap(({ name, source }) =>
	source.kind === "achievement" && GOAL_STATS.has(source.stat)
		? [{ goal: source.goal, item: name, stat: source.stat as string }]
		: []
).sort((a, b) => a.goal - b.goal);

/** `after` are the lifetime counters now, `added` what this event put on them. */
export async function shareAchievements(
	userId: Id,
	after: Readonly<Record<string, number>>,
	added: Readonly<Record<string, number>>,
	opts: MomentOptions
): Promise<void> {
	const goals = COUNTER_GOALS.filter(({ goal, stat }) => {
		const now = after[stat] ?? 0;
		return now >= goal && now - (added[stat] ?? 0) < goal;
	});
	if (goals.length > 0) {
		await shareMoment(
			"achievement",
			userId,
			{ goals },
			(previous) => ({ goals: [...(previous.goals ?? []), ...goals] }),
			opts
		);
	}
}

/** `titleId` (a title of the day or a region) went to the player. */
export async function shareTitle(
	userId: Id,
	titleId: string,
	value: number,
	opts: MomentOptions
): Promise<void> {
	const def = titleDef(titleId);
	if (!def) {
		return;
	}
	const title = { id: titleId, name: def.name, value };
	await shareMoment(
		"title_won",
		userId,
		{ titles: [title] },
		(previous) => ({
			titles: [
				...(previous.titles ?? []).filter(({ id }) => id !== titleId),
				title,
			],
		}),
		opts
	);
}

/* --------------------------------- guilds --------------------------------- */

/** The player joined the guild, or was made its owner. */
export function shareGuildMoment(
	kind: "guild_joined" | "guild_owner",
	userId: Id,
	guild: { _id: mongoose.Types.ObjectId; name: string; tag: string },
	session: MomentOptions["session"]
): Promise<void> {
	const payload = { name: guild.name, tag: guild.tag };
	return shareMoment(kind, userId, payload, () => payload, {
		refId: String(guild._id),
		refType: "Guild",
		session,
	});
}

/* --------------------------------- casino --------------------------------- */

/** Pots worth less than this ($50) are not news. */
export const BIG_WIN_CENTS = 5000;

export async function shareCoinflipWin(
	userId: Id,
	{
		number,
		pot,
		valueCents,
	}: { number: number; pot?: Pot; valueCents: number },
	opts: MomentOptions
): Promise<void> {
	if (valueCents >= BIG_WIN_CENTS) {
		const won = pot ? await potItems(pot, opts.session) : null;
		await shareMoment(
			"coinflip_win",
			userId,
			{ number, valueCents, wins: 1, ...won },
			(previous) => ({
				number,
				valueCents: (previous.valueCents ?? 0) + valueCents,
				wins: (previous.wins ?? 0) + 1,
				...joinItems(won, previous),
			}),
			opts
		);
	}
}

export async function shareJackpotWin(
	userId: Id,
	{
		pot,
		...win
	}: { chance: number; pot?: Pot; round: number; valueCents: number },
	opts: MomentOptions
): Promise<void> {
	if (win.valueCents >= BIG_WIN_CENTS) {
		const won = pot ? await potItems(pot, opts.session) : null;
		await shareMoment(
			"jackpot_win",
			userId,
			{ ...win, wins: 1, ...won },
			(previous) => ({
				...win,
				valueCents: (previous.valueCents ?? 0) + win.valueCents,
				wins: (previous.wins ?? 0) + 1,
				...joinItems(won, previous),
			}),
			opts
		);
	}
}
