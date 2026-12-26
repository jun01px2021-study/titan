// Who gets a welcome boost, and giving it (#1716).
import {
	type WelcomeBoostKind,
	type WelcomeBoostRules,
	welcomeBonusText,
} from "@hype/contracts/welcome-boost";
import { type mongoose, ProfileModel, WelcomeBoostModel } from "@hype/db";
import { toCents } from "@hype/db/lib/wallet";
import {
	ECONOMY_WELCOME_BOOST_NOTICE,
	type WelcomeBoostNotice,
} from "@hype/game-contract";

import { startFirstSteps } from "../challenges/first-steps";
import { notify } from "../core/notifications";
import type { EventCtx } from "../game/core/registry";
import { gameZone } from "../game/core/zone";
import { type PlayHistory, playHistory } from "./history";
import { welcomeBoostRules } from "./rules";

export const DAY_MS = 86_400_000;

/**
 * The boost a join at `at` starts, or null. `given` is the start of the last
 * boost of this Steam account: they played then, so the next one needs
 * another full break, and a new player's boost is given once.
 */
export function welcomeBoostKind(input: {
	at: Date;
	breakDays: number;
	given: Date | null;
	history: PlayHistory;
}): WelcomeBoostKind | null {
	const { at, breakDays, given, history } = input;
	const last = Math.max(
		given?.getTime() ?? Number.NEGATIVE_INFINITY,
		history.last?.getTime() ?? Number.NEGATIVE_INFINITY
	);
	if (at.getTime() - last < breakDays * DAY_MS) {
		return null;
	}
	return given || history.older ? "returning" : "new";
}

const UNTIL = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	hour: "2-digit",
	hourCycle: "h23",
	minute: "2-digit",
	month: "short",
	timeZone: "UTC",
});

/** "30 Dec, 18:00 UTC", in the player's own zone when they picked one. */
export function untilText(until: Date, timezone?: string | null): string {
	const zone = gameZone(timezone, until);
	const local = until.getTime() + zone.offsetSeconds * 1000;
	return `${UNTIL.format(local)} ${zone.label}`;
}

const daysText = (days: number) => (days === 1 ? "1 day" : `${days} days`);

export const minutesText = (minutes: number) =>
	minutes === 1 ? "1 minute" : `${minutes} minutes`;

/** 100000 → "$1,000" */
export const dollarsText = (cents: number) =>
	`$${(cents / 100).toLocaleString("en-US")}`;

export interface BoostPlayer {
	steamId: string;
	timezone?: string | null;
	userId: mongoose.Types.ObjectId;
}

export interface GivenBoost {
	/** Extra credits for playing in percent, 0: none. */
	creditPct: number;
	days: number;
	endsAt: Date;
	kind: WelcomeBoostKind;
	pct: number;
	/** What the starting credits are and need, null: none. */
	start: { cents: number; minutes: number } | null;
	untilText: string;
}

/** Writes the boost and its one site notification, both in `session`. */
export async function giveWelcomeBoost(
	player: BoostPlayer,
	boost: {
		fromLaunch: boolean;
		kind: WelcomeBoostKind;
		lastPlayedAt: Date | null;
		rules: WelcomeBoostRules;
		startsAt: Date;
	},
	session: mongoose.ClientSession
): Promise<GivenBoost> {
	const { fromLaunch, kind, lastPlayedAt, rules, startsAt } = boost;
	const isNew = kind === "new";
	const days = isNew ? rules.newDays : rules.returningDays;
	const pct = isNew ? rules.newPercent : rules.returningPercent;
	const endsAt = new Date(startsAt.getTime() + days * DAY_MS);
	const withCredits = isNew && rules.creditsOn;
	const creditPct = withCredits ? rules.newCreditPercent : 0;
	const startCents = withCredits ? toCents(rules.startCredits) : 0;
	await WelcomeBoostModel.updateOne(
		{ steamId: player.steamId },
		{
			$set: {
				creditPct,
				endsAt,
				fromLaunch,
				kind,
				lastPlayedAt,
				pct,
				startCents,
				startsAt,
				userId: player.userId,
			},
		},
		{ session, upsert: true }
	);
	const until = untilText(endsAt, player.timezone);
	const bonus = welcomeBonusText(pct, creditPct);
	const start =
		startCents > 0 ? { cents: startCents, minutes: rules.startMinutes } : null;
	const startText = start
		? ` Play ${minutesText(start.minutes)} and you get ${dollarsText(start.cents)} in credits. You can spend them at once, and send or trade credits when the boost ends.`
		: "";
	await notify(
		{
			category: "activity",
			href: "/bank",
			message: `${isNew ? "Welcome to Titan" : "Welcome back"}! You earn ${bonus} on our game servers for ${daysText(days)}, until ${until}.${startText}`,
			payload: { creditPct, endsAt: endsAt.toISOString(), kind, pct },
			recipientId: player.userId,
			title: `${bonus} for ${daysText(days)}`,
			type: "boost.welcome",
		},
		session
	);
	return { creditPct, days, endsAt, kind, pct, start, untilText: until };
}

/**
 * What to do next, in the same line: one welcome. A new player's own contract
 * (#2089) and who invited them. Short: the game cuts a chat line at 250 bytes.
 */
const nextText = (kind: GivenBoost["kind"], [name]: readonly string[]) => {
	if (name) {
		return ` Do "${name.replaceAll("%", "％")}" on your screen: each step pays. Invited by a friend? !invite. Time left: !boosts`;
	}
	const invited =
		kind === "new" ? " Did a friend invite you? Type !invite." : "";
	return ` Type !boosts to see the time left.${invited}`;
};

/** The chat line. The full-width sign: the game's chat reads "%" as a format. */
const chatLine = (given: GivenBoost, firstSteps: readonly string[]) =>
	`${given.kind === "new" ? "Welcome to Titan!" : "Welcome back!"} You get ${welcomeBonusText(given.pct, given.creditPct, "％")} for ${daysText(given.days)}, until ${given.untilText}.${given.start ? ` Play ${minutesText(given.start.minutes)} for ${dollarsText(given.start.cents)} in credits.` : ""}${nextText(given.kind, firstSteps)}`;

/**
 * A join on a game server, before anything of it is recorded: this join must
 * not count as the player's last game. A new player gets the First steps with
 * it, also when the boost itself is switched off. Runs in the event's transaction; when
 * two joins arrive at once one of them runs again and finds the other.
 */
export async function welcomeOnJoin(
	ctx: EventCtx,
	player: { steamId: string; userId: mongoose.Types.ObjectId },
	session: mongoose.ClientSession
): Promise<void> {
	const rules = await welcomeBoostRules(session);
	const at = ctx.occurredAt;
	const profile = await ProfileModel.findOne(
		{ userId: player.userId },
		{ lastPlayedAt: 1, legacyId: 1, "settings.timezone": 1 },
		{ session }
	).lean<{
		lastPlayedAt?: Date | null;
		legacyId?: unknown;
		settings?: { timezone?: string | null } | null;
	}>();
	const { breakDays } = rules;
	// Nearly every join ends here: they played not long ago.
	const recent = profile?.lastPlayedAt;
	if (recent && at.getTime() - recent.getTime() < breakDays * DAY_MS) {
		return;
	}
	const before = await WelcomeBoostModel.findOne(
		{ steamId: player.steamId },
		{ startsAt: 1 },
		{ session }
	).lean<{ startsAt: Date }>();
	const history = await playHistory(
		{
			lastPlayedAt: recent,
			legacyId: profile?.legacyId,
			steamId: player.steamId,
			userId: player.userId,
		},
		{ session }
	);
	const kind = welcomeBoostKind({
		at,
		breakDays,
		given: before?.startsAt ?? null,
		history,
	});
	if (!kind) {
		return;
	}
	const firstSteps =
		kind === "new" ? await startFirstSteps(player, at, session) : [];
	if (firstSteps.length > 0) {
		ctx.touch(player.steamId, "challenges");
	}
	if (!rules.enabled) {
		return;
	}
	const given = await giveWelcomeBoost(
		{ ...player, timezone: profile?.settings?.timezone },
		{
			fromLaunch: false,
			kind,
			lastPlayedAt: history.last,
			rules,
			startsAt: at,
		},
		session
	);
	const notice: WelcomeBoostNotice = {
		days: given.days,
		kind,
		pct: given.pct,
		text: chatLine(given, firstSteps),
		until: Math.floor(given.endsAt.getTime() / 1000),
	};
	ctx.notice(player.steamId, ECONOMY_WELCOME_BOOST_NOTICE, notice);
	ctx.touch(player.steamId, "profile");
}
