// The staff list of helpers (#178, /admin/helpers): players at the top Helper
// levels, as candidates to talk to. Nothing here gives a role: staff look at
// who thanked the player and decide. Staff members and banned players are
// left out.
import { hasRole } from "@hype/auth/role-rank";
import {
	HELPER_RULES,
	type HelperCandidate,
	type HelperCandidates,
	type HelperThankers,
} from "@hype/contracts/helpers";
import {
	countedRoleLevel,
	ROLE_LEVELS,
	roleLevelOf,
} from "@hype/contracts/role-levels";
import { HelperThanksModel, mongoose, ProfileModel, UserModel } from "@hype/db";

import { handSetLevels } from "../titles/role-level-rows";
import { helperCounts } from "./counts";

type ObjectId = mongoose.Types.ObjectId;
type Person = HelperCandidate["user"];

const LIST_LIMIT = 100;
const THANKERS_LIMIT = 50;

/** Name and picture of these players; one without a profile is not in the map. */
async function peopleOf(ids: ObjectId[]): Promise<Map<string, Person>> {
	const rows = await ProfileModel.find(
		{ userId: { $in: ids } },
		{ avatar: 1, name: 1, steamId: 1, userId: 1 }
	).lean<
		{ avatar?: string; name?: string; steamId: string; userId: ObjectId }[]
	>();
	return new Map(
		rows.map((row) => [
			String(row.userId),
			{
				avatar: row.avatar || null,
				id: String(row.userId),
				name: row.name || row.steamId,
				steamId: row.steamId,
			},
		])
	);
}

const nobody = (id: string): Person => ({
	avatar: null,
	id,
	name: "Unknown player",
	steamId: null,
});

/** Everybody thanked often enough for the least level of the list. */
async function oftenThanked(need: number): Promise<ObjectId[]> {
	const rows = await HelperThanksModel.aggregate<{ _id: ObjectId }>([
		{ $group: { _id: "$helperId", count: { $sum: 1 } } },
		{ $match: { count: { $gte: need } } },
		{ $project: { _id: 1 } },
	]);
	return rows.map((row) => row._id);
}

/** GET /api/admin/helpers: the most thanked first. */
export async function helperCandidates(): Promise<HelperCandidates> {
	const minLevel = HELPER_RULES.candidateLevel;
	const need = ROLE_LEVELS.helper.steps[minLevel - 1]?.need ?? 1;
	const [often, hand] = await Promise.all([
		oftenThanked(need),
		handSetLevels("helper"),
	]);
	const ids = [
		...new Set([
			...often.map(String),
			...[...hand].flatMap(([id, level]) => (level >= minLevel ? [id] : [])),
		]),
	].map((id) => new mongoose.Types.ObjectId(id));
	const [counts, users] = await Promise.all([
		helperCounts(ids),
		UserModel.find(
			{ _id: { $in: ids }, banned: { $ne: true } },
			{ role: 1 }
		).lean<{ _id: ObjectId; role?: string | null }[]>(),
	]);
	const rows = users
		.filter((user) => !hasRole(user.role, "mod"))
		.map((user) => {
			const id = String(user._id);
			const { count, last } = counts.get(id) ?? { count: 0, last: null };
			const counted = countedRoleLevel("helper", count);
			const level = roleLevelOf(counted, hand.get(id));
			return {
				byHand: level > counted,
				count,
				id,
				lastThanksAt: last?.toISOString() ?? null,
				level,
			};
		})
		.filter((row) => row.level >= minLevel)
		.sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
		.slice(0, LIST_LIMIT);
	const people = await peopleOf(
		rows.map((row) => new mongoose.Types.ObjectId(row.id))
	);
	return {
		items: rows.map(({ id, ...row }) => ({
			...row,
			user: people.get(id) ?? nobody(id),
		})),
		minLevel,
	};
}

/** GET /api/admin/helpers/:id: who thanked a player, the newest first. */
export async function helperThankers(userId: string): Promise<HelperThankers> {
	const rows = await HelperThanksModel.find({
		helperId: new mongoose.Types.ObjectId(userId),
	})
		.sort({ createdAt: -1 })
		.limit(THANKERS_LIMIT)
		.lean<{ createdAt: Date; newcomerId: ObjectId }[]>();
	const ids = rows.map((row) => row.newcomerId);
	const [people, banned] = await Promise.all([
		peopleOf(ids),
		UserModel.distinct("_id", { _id: { $in: ids }, banned: true }),
	]);
	const bannedIds = new Set(banned.map(String));
	return {
		items: rows.map((row) => {
			const id = String(row.newcomerId);
			return {
				banned: bannedIds.has(id),
				createdAt: row.createdAt.toISOString(),
				user: people.get(id) ?? nobody(id),
			};
		}),
	};
}
