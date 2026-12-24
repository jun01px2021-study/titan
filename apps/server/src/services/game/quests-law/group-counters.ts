// `groupquest:` counters (titantf/titan#196). The event's transaction only
// inserts one waiting row and adds to the player's own part: the shared counter
// is a document every player of a server would write at once, so it is added up
// after the commit (./group-fold.ts), like the community goal.
//
// The server comes from the signed-in game server and the party from the site's
// party board, never from the plugin. An event that arrives twice is stopped by
// its id before this runs.
import {
	GameGroupQuestDeltaModel,
	GameGroupQuestPartModel,
	GameGroupQuestRunModel,
} from "@hype/db";
import {
	GROUP_TEAMS,
	lawModuleClass,
	QUEST_COUNTER_RATES,
} from "@hype/game-contract";

import { refuseByPlace } from "../challenges-contracts/place-refusals";
import { refuseIdleLaw } from "../core/idle-server";
import type {
	CounterEntryInput,
	CounterWindow,
	EventCtx,
} from "../core/registry";
import type { ObjectId } from "../core/types";
import {
	GROUP_GRACE_MS,
	type GroupDef,
	type GroupParty,
	groupPartyOf,
	openGroupQuests,
	partyRun,
	type RunRef,
	serverRun,
	teamRun,
} from "./group-defs";
import { foldSoon } from "./group-fold";

/** The points of one entry that count: the same pace as a daily contract. */
function counted(
	{ code, goal }: GroupDef,
	{ delta, key }: CounterEntryInput,
	{ allow, from, to }: CounterWindow
): number {
	const rate = QUEST_COUNTER_RATES[lawModuleClass(code)];
	const minutes = Math.max(0, to.getTime() - from.getTime()) / 60_000;
	const cap = Math.min(delta, Math.floor(rate * minutes + rate));
	return Math.min(goal, allow ? allow(key, cap, rate, rate) : cap);
}

/** The shared counter an entry belongs to; null when there is none for it. */
function runOf(
	ctx: EventCtx,
	def: GroupDef,
	parts: readonly string[],
	party: GroupParty | null
): RunRef | null {
	if (def.scope === "team") {
		const team = GROUP_TEAMS.find((known) => known === parts[1]);
		return team && parts.length === 2
			? teamRun(def.id, ctx.server._id, team, ctx.occurredAt)
			: null;
	}
	if (parts.length !== 1) {
		return null;
	}
	if (def.scope === "server") {
		return serverRun(def.id, ctx.server._id, ctx.occurredAt);
	}
	return party && partyRun(def.id, party);
}

async function addPoints(
	ctx: EventCtx,
	owner: { steamId: string; userId: ObjectId },
	def: GroupDef,
	run: RunRef,
	points: number
): Promise<void> {
	const { session } = ctx;
	await GameGroupQuestDeltaModel.create(
		[{ delta: points, endsAt: run.endsAt, runKey: run.key }],
		{ session }
	);
	await GameGroupQuestPartModel.updateOne(
		{ runKey: run.key, steamId: owner.steamId },
		{
			$inc: { points },
			$setOnInsert: {
				endsAt: run.endsAt,
				outcome: null,
				questId: def.id,
				settledAt: null,
				userId: owner.userId,
			},
		},
		{ session, upsert: true }
	);
	ctx.afterCommit(() => foldSoon(run.key));
}

/** `groupquest:` prefix handler. */
export async function applyGroupQuestCounters(
	ctx: EventCtx,
	entries: CounterEntryInput[],
	window: CounterWindow
): Promise<{ ignored: string[] }> {
	const { steamId, userId } = ctx;
	if (!(steamId && userId)) {
		return { ignored: entries.map((entry) => entry.key) };
	}
	const defs = new Map(
		(await openGroupQuests(ctx.occurredAt)).map((def) => [String(def.id), def])
	);
	const defOf = ({ parts }: CounterEntryInput) => defs.get(parts[0] ?? "");
	const known = entries.filter((entry) => defOf(entry));
	const paid = refuseIdleLaw(
		ctx,
		"quests",
		known,
		(entry) => defOf(entry)?.code
	);
	const { allowed } = await refuseByPlace(
		ctx,
		"quests",
		paid.allowed,
		window,
		(entry) => {
			const def = defOf(entry);
			return def && { code: def.code, filter: def.filter };
		}
	);
	const party = allowed.some((entry) => defOf(entry)?.scope === "party")
		? await groupPartyOf(userId, ctx.occurredAt)
		: null;
	const wanted = allowed.flatMap((entry) => {
		const def = defOf(entry);
		const run = def && runOf(ctx, def, entry.parts, party);
		return def && run ? [{ def, entry, run }] : [];
	});
	const full = new Set(
		(
			await GameGroupQuestRunModel.find(
				{
					completedAt: { $lte: new Date(Date.now() - GROUP_GRACE_MS) },
					key: { $in: wanted.map(({ run }) => run.key) },
					status: "complete",
				},
				{ key: 1 },
				{ session: ctx.session }
			).lean()
		).map((run) => run.key)
	);
	const done = new Set<string>();
	for (const { def, entry, run } of wanted) {
		const points = counted(def, entry, window);
		if (points < entry.delta) {
			ctx.audit({ clamped: true, groupQuestClamped: true });
		}
		if (points > 0 && !full.has(run.key)) {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction, ordered writes
			await addPoints(ctx, { steamId, userId }, def, run, points);
			done.add(entry.key);
		}
	}
	if (done.size < entries.length) {
		// Something did not count: the game reads the player's part again.
		ctx.touch(steamId, "groupQuests");
	}
	return {
		ignored: entries.map((entry) => entry.key).filter((key) => !done.has(key)),
	};
}
