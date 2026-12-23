// Auto seed (#1691): answers "where should this AFK account be?" for the
// launcher and the game, keeps a place for it and pays the extra XP. Every
// limit is decided here, so a changed client gets nothing extra. The rules
// are pure and in ./rules.
import type {
	AutoSeedAnswer,
	AutoSeedNextInput,
	AutoSeedRules,
} from "@hype/contracts/auto-seed";
import {
	AutoSeedModel,
	GamePlayerStateModel,
	mongoose,
	ProfileModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { logEvent } from "../../../lib/request-log";
import { utcDayKey } from "../../game/economy/clock";
import {
	boostOf,
	checkTime,
	decide,
	LATEST,
	movesOfHour,
	rankServers,
	SEEDER_FRESH_MS,
	type SeedServer,
} from "./rules";
import { holders, loadWorld, type World } from "./world";
import { autoSeedRules } from "./xp";

type ObjectId = mongoose.Types.ObjectId;

/** The account's row, created on its first question. */
async function rowOf(userId: ObjectId) {
	const upsert = () =>
		AutoSeedModel.findOneAndUpdate(
			{ userId },
			{ $setOnInsert: { userId } },
			{ returnDocument: "after", upsert: true }
		).lean();
	const row = await upsert().catch((error: unknown) => {
		if (isDuplicateKeyError(error)) {
			return upsert();
		}
		throw error;
	});
	if (!row) {
		throw new Error("The Auto seed row could not be written");
	}
	return row;
}

/**
 * Keep a place on `server`. Two accounts may ask at the same moment, so the
 * place is written first and counted after: the one that came later gives it
 * back.
 */
async function reserve(
	userId: ObjectId,
	server: SeedServer,
	rules: AutoSeedRules
): Promise<Date | null> {
	const now = new Date();
	const until = new Date(now.getTime() + rules.reserveSeconds * 1000);
	const serverId = new mongoose.Types.ObjectId(server.id);
	const mine = await AutoSeedModel.findOneAndUpdate(
		{ userId },
		{
			$set: { reservedAt: now, reservedUntil: until, targetServerId: serverId },
		},
		{ returnDocument: "after" }
	).lean();
	if (!mine) {
		return null;
	}
	const { kept, there } = holders(now);
	const onTheWay = await AutoSeedModel.find({
		...kept,
		targetServerId: serverId,
		userId: { $ne: userId },
	})
		.select({ reservedAt: 1 })
		.lean();
	const arrived = await AutoSeedModel.countDocuments({
		...there,
		currentServerId: serverId,
		$nor: [kept],
		userId: { $ne: userId },
	});
	const before = onTheWay.filter((row) => {
		const at = row.reservedAt?.getTime() ?? 0;
		return (
			at < now.getTime() ||
			(at === now.getTime() && String(row._id) < String(mine._id))
		);
	}).length;
	// `free` has the places kept a moment ago taken off: put them back, `before` counts them.
	return before + arrived < rules.maxSeedersPerServer &&
		before < server.free + server.kept
		? until
		: null;
}

/** Boost XP paid to the account on this UTC day. */
async function boostXpToday(steamId: string, now: Date): Promise<number> {
	const state = await GamePlayerStateModel.findOne(
		{ steamId },
		{ accrual: 1 }
	).lean<{ accrual?: { autoSeedXpToday?: number; econDay?: string } }>();
	return state?.accrual?.econDay === utcDayKey(now)
		? (state.accrual.autoSeedXpToday ?? 0)
		: 0;
}

export interface AskInput extends AutoSeedNextInput {
	/** false: the player stays where they are and gets only the boost. */
	canMove?: boolean;
	now?: Date;
	/** Only these regions, nearest first (the game); null = everywhere. */
	regions?: readonly string[] | null;
	/** The game knows this better than the last heartbeat. */
	roundRunning?: boolean;
	source: "game" | "launcher";
	userId: ObjectId;
}

const none = (
	reason: AutoSeedAnswer["reason"],
	checkAt: Date
): AutoSeedAnswer => ({
	action: "none",
	boost: null,
	checkAgainAt: checkAt.toISOString(),
	reason,
	reservedUntil: null,
	server: null,
});

/** The launcher asks for this account at the moment, so the game must not move it. */
const launcherHolds = (launcherAt: Date | null | undefined, now: Date) =>
	(launcherAt?.getTime() ?? 0) > now.getTime() - SEEDER_FRESH_MS;

/** The public answer, and what only the game server gets. */
export interface NextAutoSeed {
	address: string | null;
	answer: AutoSeedAnswer;
	/** The last move brought the player to the server they are on. */
	arrived: boolean;
}

/** An arrival is news to the game this long. */
const ARRIVED_MS = 15 * 60_000;

type Row = Awaited<ReturnType<typeof rowOf>>;

/** One question, with everything the answer depends on. */
interface Question {
	arrived: boolean;
	current: SeedServer | null;
	input: AskInput;
	now: Date;
	reservedUntil: Date | null;
	row: Row;
	rules: AutoSeedRules;
	world: World;
	xpToday: number;
}

const nothing = (
	reason: AutoSeedAnswer["reason"],
	checkAt: Date
): NextAutoSeed => ({
	address: null,
	answer: none(reason, checkAt),
	arrived: false,
});

/** The server the player is on, as the rules see it. */
function currentOf(input: AskInput, world: World): SeedServer | null {
	const found = input.current ? world.servers.get(input.current) : undefined;
	if (!found) {
		return null;
	}
	return {
		...found,
		// An AFK player takes no part in the rounds of such a server.
		roundRunning: !found.idle && (input.roundRunning ?? found.roundRunning),
	};
}

/** Servers the player can go to, best first. */
function candidatesOf({
	current,
	input,
	rules,
	world,
}: Question): SeedServer[] {
	if (input.canMove === false) {
		return [];
	}
	const near = input.regions ?? null;
	return rankServers([...world.servers.values()], {
		currentId: input.current,
		pings: input.pings,
		regions: near && current ? [...near, current.region] : near,
		rules,
	});
}

/** The player stays, or there is nowhere to go. */
function quietAnswer(
	{ arrived, current, now, row, rules, xpToday }: Question,
	reason: AutoSeedAnswer["reason"],
	checkAt: Date
): NextAutoSeed {
	if (!current) {
		return nothing(reason, checkAt);
	}
	const movedAt = row.moves.at(-1)?.getTime() ?? 0;
	return {
		address: null,
		answer: {
			...none(reason, checkAt),
			action: "stay",
			boost: boostOf(current, rules, xpToday),
			server: { id: current.id, name: current.name },
		},
		arrived: arrived && movedAt > now.getTime() - ARRIVED_MS,
	};
}

/** A place on `server`, or null when others took it in the meantime. */
async function moveTo(
	{ input, now, reservedUntil, row, rules, world, xpToday }: Question,
	server: SeedServer,
	counted: boolean
): Promise<NextAutoSeed | null> {
	// The same answer again does not keep the place any longer.
	const kept =
		!counted && reservedUntil && reservedUntil > now ? reservedUntil : null;
	const until = kept ?? (await reserve(input.userId, server, rules));
	if (!until) {
		return null;
	}
	if (counted) {
		await AutoSeedModel.updateOne(
			{ userId: input.userId },
			{ $set: { moves: [...movesOfHour(row.moves, now), now] } }
		);
	}
	logEvent("info", {
		action: "servers.auto_seed.move",
		active: server.active,
		counted,
		from: input.current,
		seeders: server.seeders,
		source: input.source,
		to: server.id,
	});
	return {
		address: world.addresses.get(server.id) ?? null,
		answer: {
			action: "move",
			boost: boostOf(server, rules, xpToday),
			checkAgainAt: checkTime(now, until.getTime()).toISOString(),
			reason: "needed",
			reservedUntil: until.toISOString(),
			server: { id: server.id, name: server.name },
		},
		arrived: false,
	};
}

/** Everything the answer depends on; the question itself is written down here. */
async function questionOf(
	input: AskInput,
	row: Row,
	rules: AutoSeedRules,
	steamId: string,
	now: Date
): Promise<Question> {
	const { userId } = input;
	const [world, xpToday] = await Promise.all([
		loadWorld(userId, now),
		boostXpToday(steamId, now),
	]);
	const current = currentOf(input, world);
	const arrived =
		current !== null && current.id === String(row.targetServerId ?? "");
	const reservedUntil = arrived ? null : (row.reservedUntil ?? null);
	await AutoSeedModel.updateOne(
		{ userId },
		{
			$set: {
				askedAt: now,
				currentServerId: input.current
					? new mongoose.Types.ObjectId(input.current)
					: null,
				reservedUntil,
				...(input.source === "launcher" ? { launcherAt: now } : {}),
			},
		}
	);
	return {
		arrived,
		current,
		input,
		now,
		reservedUntil,
		row,
		rules,
		world,
		xpToday,
	};
}

/** The player is on `server` and not AFK. */
const isPlaying = (world: World, server: SeedServer, steamId: string) =>
	world.live
		.get(server.id)
		?.playerList.some((p) => p.steamId === steamId && !p.afk) ?? false;

/** Where the account should be now. */
export async function nextAutoSeed(input: AskInput): Promise<NextAutoSeed> {
	const now = input.now ?? new Date();
	const { userId } = input;
	const rules = await autoSeedRules();
	if (!rules.enabled) {
		return nothing("off", checkTime(now, LATEST));
	}
	const row = await rowOf(userId);
	if (input.source === "game" && launcherHolds(row.launcherAt, now)) {
		return nothing("launcher", checkTime(now, LATEST));
	}
	const profile = await ProfileModel.findOne({ userId })
		.select({ steamId: 1 })
		.lean();
	const steamId = profile?.steamId ?? "";
	const question = await questionOf(input, row, rules, steamId, now);
	const { current, reservedUntil, world } = question;
	const decision = decide({
		candidates: candidatesOf(question),
		current,
		history: {
			moves: row.moves,
			reservedUntil,
			targetId: row.targetServerId ? String(row.targetServerId) : null,
		},
		now,
		playing: current !== null && isPlaying(world, current, steamId),
		rules,
	});
	if (decision.action !== "move") {
		return quietAnswer(question, decision.reason, decision.checkAt);
	}
	for (const { counted, server } of decision.options) {
		// biome-ignore lint/performance/noAwaitInLoops: the next server only when this one is taken
		const move = await moveTo(question, server, counted);
		if (move) {
			return move;
		}
	}
	// Every place went to someone else in the meantime.
	await AutoSeedModel.updateOne(
		{ userId },
		{
			$set: { reservedUntil: null, targetServerId: row.targetServerId ?? null },
		}
	);
	return quietAnswer(
		question,
		current ? "noBetterServer" : "noServer",
		checkTime(now)
	);
}

/**
 * The account stops: its place is free again and the boost ends. A move it did
 * not make (the place was still kept, and it is not on that server) is given
 * back. The game cannot stop an account the launcher asks for.
 */
export async function stopAutoSeed(
	userId: ObjectId,
	source: AskInput["source"],
	currentId: string | null = null
): Promise<void> {
	const now = new Date();
	const row = await AutoSeedModel.findOne({ userId }).lean();
	if (!row || (source === "game" && launcherHolds(row.launcherAt, now))) {
		return;
	}
	const open =
		(row.reservedUntil?.getTime() ?? 0) > now.getTime() &&
		String(row.targetServerId) !== currentId;
	await AutoSeedModel.updateOne(
		{ userId },
		{
			$set: {
				askedAt: null,
				launcherAt: null,
				moves: open ? row.moves.slice(0, -1) : row.moves,
				reservedUntil: null,
				...(open ? { targetServerId: null } : {}),
			},
		}
	);
}
