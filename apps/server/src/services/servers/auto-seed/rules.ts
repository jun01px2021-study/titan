// Auto seed (#1691), the pure part: which server needs players most, when an
// account may move and how big the extra XP is. ./service reads and writes.
import {
	AUTO_SEED_DEFAULT_RULES,
	type AutoSeedBoost,
	type AutoSeedReason,
	type AutoSeedRules,
	autoSeedRulesSchema,
} from "@hype/contracts/auto-seed";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** An account counts as an Auto seed player this long after its last question. */
export const SEEDER_FRESH_MS = 10 * MINUTE;
/** Shortest and longest wait before the next question (the longest keeps it fresh). */
const ASK_MIN_MS = MINUTE;
const ASK_MAX_MS = 5 * MINUTE;
/** `checkTime` of an answer that will not change soon. */
export const LATEST = Number.POSITIVE_INFINITY;
/** An empty server counts as busy at this hour from this many people on average. */
const USUAL_MIN = 1;

/** The stored numbers, or the defaults when there are none or they are broken. */
export function parseAutoSeedRules(stored: unknown): AutoSeedRules {
	const parsed = autoSeedRulesSchema.safeParse(stored ?? {});
	return parsed.success ? parsed.data : AUTO_SEED_DEFAULT_RULES;
}

/** What the rules need to know about one live server. */
export interface SeedServer {
	/** People who are not AFK; bots left out. */
	active: number;
	/** Free slots anyone may take, places kept for other Auto seed players taken off. */
	free: number;
	id: string;
	/** AFK players are no help there (`afkIsNoHelp`), so it never needs one. */
	idle: boolean;
	/** Places kept for others on the way (taken off `free`, part of `seeders`). */
	kept: number;
	locked: boolean;
	name: string;
	region: string;
	/** A wave or round is running. */
	roundRunning: boolean;
	/** Auto seed players there or on the way, this account left out. */
	seeders: number;
	slots: number;
	/** People there at this hour on an average day. */
	usual: number;
}

/** The boost ends when this many people play. */
export const busyFrom = (
	server: Pick<SeedServer, "slots">,
	rules: AutoSeedRules
): number => Math.max(1, Math.ceil((server.slots * rules.busyPercent) / 100));

export const needsPlayers = (
	server: SeedServer,
	rules: AutoSeedRules
): boolean =>
	!server.idle && server.slots > 0 && server.active < busyFrom(server, rules);

/** The extra XP in percent of the base: the emptier the server, the higher. */
export const boostPercent = (
	server: SeedServer,
	rules: AutoSeedRules
): number =>
	rules.enabled && needsPlayers(server, rules)
		? Math.ceil(
				(rules.boostMaxPercent * (busyFrom(server, rules) - server.active)) /
					busyFrom(server, rules)
			)
		: 0;

export function boostOf(
	server: SeedServer,
	rules: AutoSeedRules,
	xpToday: number
): AutoSeedBoost | null {
	const percent = boostPercent(server, rules);
	if (percent === 0) {
		return null;
	}
	const xpLeftToday = Math.max(0, rules.boostDailyXp - xpToday);
	return {
		activePlayers: server.active,
		endsAtPlayers: busyFrom(server, rules),
		percent: xpLeftToday > 0 ? percent : 0,
		xpLeftToday,
	};
}

/** Extra XP on `baseXp`, never over what is left of the day. */
export const seedXp = (
	baseXp: number,
	percent: number,
	usedToday: number,
	rules: AutoSeedRules
): number =>
	Math.max(
		0,
		Math.min(
			Math.floor((baseXp * percent) / 100),
			rules.boostDailyXp - usedToday
		)
	);

export interface PickOptions {
	currentId: string | null;
	pings: Readonly<Record<string, number>>;
	/** Only these regions, nearest first (the game); null = everywhere (the launcher). */
	regions: readonly string[] | null;
	rules: AutoSeedRules;
}

/** 0: someone waits there, 1: empty but usually busy now, 2: empty. */
function group(server: SeedServer): number {
	if (server.active > 0) {
		return 0;
	}
	return server.usual >= USUAL_MIN ? 1 : 2;
}

/** The servers an account may go to, the one that needs players most first. */
export function rankServers(
	servers: readonly SeedServer[],
	{ currentId, pings, regions, rules }: PickOptions
): SeedServer[] {
	// A ping nobody measured is not high, but a measured one goes first.
	const ping = (s: SeedServer) => pings[s.id] ?? rules.maxPingMs + 1;
	const near = (s: SeedServer) => regions?.indexOf(s.region) ?? 0;
	return servers
		.filter(
			(s) =>
				s.id !== currentId &&
				!s.locked &&
				s.free > 0 &&
				s.seeders < rules.maxSeedersPerServer &&
				(pings[s.id] ?? 0) <= rules.maxPingMs &&
				(regions === null || regions.includes(s.region)) &&
				needsPlayers(s, rules)
		)
		.sort(
			(a, b) =>
				group(a) - group(b) ||
				near(a) - near(b) ||
				b.active - a.active ||
				(group(a) === 1 ? b.usual - a.usual : 0) ||
				ping(a) - ping(b) ||
				b.usual - a.usual ||
				a.id.localeCompare(b.id)
		);
}

/** What the account did before. */
export interface SeedHistory {
	moves: readonly Date[];
	reservedUntil: Date | null;
	targetId: string | null;
}

export interface DecideInput {
	/** Ranked servers (`rankServers`). */
	candidates: readonly SeedServer[];
	/** null when the account is on no live server. */
	current: SeedServer | null;
	history: SeedHistory;
	now: Date;
	/** The player is back and plays on the current server. */
	playing: boolean;
	rules: AutoSeedRules;
}

export type Decision =
	| { action: "none" | "stay"; checkAt: Date; reason: AutoSeedReason }
	/** The servers to try in order; `counted` ones use up a move of this hour. */
	| {
			action: "move";
			options: { counted: boolean; server: SeedServer }[];
			reason: "needed";
	  };

/** Between one and five minutes from now, at `at` when that is inside. */
export const checkTime = (now: Date, at = 0): Date =>
	new Date(
		Math.min(
			now.getTime() + ASK_MAX_MS,
			Math.max(now.getTime() + ASK_MIN_MS, at)
		)
	);

export const movesOfHour = (moves: readonly Date[], now: Date): Date[] =>
	moves.filter((at) => at.getTime() > now.getTime() - HOUR);

export function decide(input: DecideInput): Decision {
	const { candidates, current, history, now, playing, rules } = input;
	const quiet = (reason: AutoSeedReason, at?: number): Decision => ({
		action: current ? "stay" : "none",
		checkAt: checkTime(now, at),
		reason,
	});
	if (!rules.enabled) {
		return { action: "none", checkAt: checkTime(now, LATEST), reason: "off" };
	}
	if (current && needsPlayers(current, rules)) {
		return quiet("helping");
	}
	if (current && playing) {
		return quiet("playing");
	}
	if (candidates.length === 0) {
		return quiet(current ? "noBetterServer" : "noServer");
	}
	const recent = movesOfHour(history.moves, now);
	const open =
		history.reservedUntil !== null &&
		history.reservedUntil.getTime() > now.getTime();
	// The same answer again, or a player whose game closed on the way: not a new move.
	const isSame = (s: SeedServer) =>
		s.id === history.targetId && (open || (!current && recent.length > 0));
	const last = history.moves.at(-1);
	const stayUntil = last ? last.getTime() + rules.minStayMinutes * MINUTE : 0;
	const waits = current !== null && stayUntil > now.getTime();
	const usedUp = recent.length >= rules.maxMovesPerHour;
	const allowed = waits || usedUp ? candidates.filter(isSame) : [...candidates];
	if (allowed.length === 0) {
		return waits
			? quiet("minStay", stayUntil)
			: quiet("hourlyLimit", (recent[0]?.getTime() ?? 0) + HOUR);
	}
	if (current?.roundRunning) {
		return quiet("roundRunning");
	}
	return {
		action: "move",
		// A place that is still kept goes first, so asking twice never changes it.
		options: allowed
			.map((server) => ({ counted: !isSame(server), server }))
			.sort((a, b) => Number(a.counted) - Number(b.counted)),
		reason: "needed",
	};
}
