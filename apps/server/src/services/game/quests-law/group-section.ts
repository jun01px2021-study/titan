// What the game shows of group contracts (titantf/titan#196): the server
// section `groupQuests` (the contracts, and this server and its teams today)
// and the snapshot section `groupQuests` (the player's own part, their reward
// and their party). Every read is by unique key.
import {
	GameGroupQuestPartModel,
	GameGroupQuestPayoutModel,
	GameGroupQuestRunModel,
} from "@hype/db";
import {
	type GroupQuest,
	type GroupQuestsSection,
	GroupQuestsSectionSchema,
	type GroupQuestsServerSection,
	GroupQuestsServerSectionSchema,
	type GroupTeam,
	groupDay,
} from "@hype/game-contract";

import type { ObjectId } from "../core/types";
import { battlepassStatus } from "./battlepass";
import {
	type GroupDef,
	type GroupParty,
	groupPartyOf,
	openGroupQuests,
	partyRun,
	serverRun,
	teamRun,
} from "./group-defs";
import { questReward } from "./quest-rows";
import { unix } from "./quest-values";

interface RunState {
	goal: number;
	minPart: number;
	progress: number;
}

async function runsOf(keys: readonly string[]): Promise<Map<string, RunState>> {
	if (keys.length === 0) {
		return new Map();
	}
	const runs = await GameGroupQuestRunModel.find(
		{ key: { $in: [...keys] } },
		{ goal: 1, key: 1, minPart: 1, progress: 1 }
	).lean();
	return new Map(runs.map((run) => [run.key, run]));
}

/** Never more than the goal: points on their way when it was full come on top. */
const shown = (run: RunState | undefined): number =>
	run ? Math.min(run.goal, Math.max(0, Math.trunc(run.progress))) : 0;

/** The runs of a server and its teams on the day of `at`. */
const keysOf = (
	{ id, scope }: GroupDef,
	serverId: ObjectId | string,
	at: Date
) => ({
	blue: scope === "team" ? teamRun(id, serverId, "blue", at).key : "",
	red: scope === "team" ? teamRun(id, serverId, "red", at).key : "",
	server: scope === "server" ? serverRun(id, serverId, at).key : "",
});

/** Server section `groupQuests`. */
export async function loadGroupQuestsServerSection(
	serverId: ObjectId | string,
	now = new Date()
): Promise<GroupQuestsServerSection> {
	const defs = await openGroupQuests(now);
	const rows = defs.map((def) => ({ def, keys: keysOf(def, serverId, now) }));
	const runs = await runsOf(
		rows.flatMap(({ keys }) => Object.values(keys).filter(Boolean))
	);
	const items: GroupQuest[] = rows.map(({ def, keys }) => {
		// A run keeps the goal it started with. The teams start on their own, so
		// after an edit the higher goal is the one that is true for both.
		const started = [keys.server, keys.red, keys.blue].flatMap(
			(key) => runs.get(key) ?? []
		);
		const terms = started.length
			? started.reduce((a, b) => (b.goal > a.goal ? b : a))
			: def;
		return {
			code: def.code,
			description: def.description,
			filter: def.filter,
			goal: terms.goal,
			hard: def.hard,
			id: String(def.id),
			minPart: terms.minPart,
			progress: shown(runs.get(keys.server)),
			progressBlue: shown(runs.get(keys.blue)),
			progressRed: shown(runs.get(keys.red)),
			scope: def.scope,
		};
	});
	return GroupQuestsServerSectionSchema.parse({ day: groupDay(now), items });
}

/** The key of the run a player's part is in, per kind of place. */
function ownKeys(
	def: GroupDef,
	serverId: ObjectId | string,
	party: GroupParty | null,
	now: Date
): { mine: string } & Record<GroupTeam, string> {
	const { blue, red, server } = keysOf(def, serverId, now);
	const ofParty =
		def.scope === "party" && party ? partyRun(def.id, party).key : "";
	return { blue, mine: server || ofParty, red };
}

/** Snapshot section `groupQuests` (the same for the same stored state). */
export async function loadGroupQuestsSection(
	{ steamId, userId }: { steamId: string; userId: ObjectId },
	serverId: ObjectId | string,
	now = new Date()
): Promise<GroupQuestsSection> {
	const day = groupDay(now);
	const defs = await openGroupQuests(now);
	if (defs.length === 0) {
		return { day, items: [], partyEndsAt: 0 };
	}
	const party = defs.some((def) => def.scope === "party")
		? await groupPartyOf(userId, now)
		: null;
	const rows = defs.map((def) => ({
		def,
		keys: ownKeys(def, serverId, party, now),
	}));
	const keys = rows.flatMap((row) => Object.values(row.keys).filter(Boolean));
	const [parts, runs, payouts, pass] = await Promise.all([
		GameGroupQuestPartModel.find(
			{ runKey: { $in: keys }, steamId },
			{ points: 1, runKey: 1 }
		).lean(),
		runsOf(party ? defs.map((def) => partyRun(def.id, party).key) : []),
		GameGroupQuestPayoutModel.find({ day, steamId }, { questId: 1 }).lean(),
		battlepassStatus(userId, now),
	]);
	const points = new Map(parts.map((part) => [part.runKey, part.points]));
	const paid = new Set(payouts.map((payout) => String(payout.questId)));
	const mineIn = (key: string) => Math.max(0, points.get(key) ?? 0);
	return GroupQuestsSectionSchema.parse({
		day,
		items: rows.map(({ def, keys: own }) => ({
			id: String(def.id),
			mine: mineIn(own.mine),
			mineBlue: mineIn(own.blue),
			mineRed: mineIn(own.red),
			paid: paid.has(String(def.id)),
			party: party ? shown(runs.get(partyRun(def.id, party).key)) : 0,
			reward: questReward(
				{ pay: def.pay, plusOnly: false, reward: def.reward },
				pass
			),
		})),
		partyEndsAt: unix(party?.endsAt) ?? 0,
	});
}
